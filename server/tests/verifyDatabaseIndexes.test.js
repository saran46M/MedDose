const test = require("node:test");
const assert = require("node:assert/strict");
const {
  expectedIndexes,
  verifyAllIndexMetadata,
  verifyDatabaseIndexes
} = require("../scripts/verifyDoseLogIndex");

const makeIndexes = (expected, options = {}) => [{
  key: Object.fromEntries(
    options.keys || expected.keys
  ),
  unique: options.unique !== undefined ? options.unique : true,
  ...(options.sparse ? { sparse: true } : {}),
  ...(options.partial
    ? { partialFilterExpression: { email: { $exists: true } } }
    : {})
}];

const validMetadata = () =>
  Object.fromEntries(
    expectedIndexes.map((expected) => [
      expected.collectionName,
      makeIndexes(expected)
    ])
  );

test("accepts a correct unique index for each critical collection", () => {
  assert.deepEqual(verifyAllIndexMetadata(validMetadata()), []);
});

for (const expected of expectedIndexes) {
  test(`rejects a missing ${expected.name} index`, () => {
    const metadata = validMetadata();
    metadata[expected.collectionName] = [];
    const error = verifyAllIndexMetadata(metadata)[0];

    assert.ok(
      error.includes(`${expected.collectionName}: missing expected ${expected.name}`)
    );
  });

  test(`rejects a non-unique ${expected.name} index`, () => {
    const metadata = validMetadata();
    metadata[expected.collectionName] = makeIndexes(expected, {
      unique: false
    });
    const error = verifyAllIndexMetadata(metadata)[0];

    assert.ok(
      error.includes(`${expected.collectionName}: expected ${expected.name} index to have unique: true`)
    );
  });

  test(`rejects a sparse ${expected.name} index`, () => {
    const metadata = validMetadata();
    metadata[expected.collectionName] = makeIndexes(expected, {
      sparse: true
    });
    const error = verifyAllIndexMetadata(metadata)[0];

    assert.ok(
      error.includes(`${expected.collectionName}: expected ${expected.name} index to have sparse: false`)
    );
  });

  test(`rejects a partial ${expected.name} index`, () => {
    const metadata = validMetadata();
    metadata[expected.collectionName] = makeIndexes(expected, {
      partial: true
    });
    const error = verifyAllIndexMetadata(metadata)[0];

    assert.ok(
      error.includes(`${expected.collectionName}: expected ${expected.name} index without partialFilterExpression`)
    );
  });
}

test("rejects incorrect key order for the compound DoseLog index", () => {
  const expected = expectedIndexes.find(
    (index) => index.collectionName === "doselogs"
  );
  const metadata = validMetadata();
  metadata[expected.collectionName] = makeIndexes(expected, {
    keys: [...expected.keys].reverse()
  });

  assert.ok(
    verifyAllIndexMetadata(metadata)[0].includes(
      "doselogs: missing expected DoseLog medication + scheduledDate + timeSlot"
    )
  );
});

test("reads actual index metadata from every expected collection", async () => {
  const queriedCollections = [];
  const errors = await verifyDatabaseIndexes({
    db: {
      collection(collectionName) {
        queriedCollections.push(collectionName);
        const expected = expectedIndexes.find(
          (index) => index.collectionName === collectionName
        );
        return {
          indexes: async () => makeIndexes(expected)
        };
      }
    }
  });

  assert.deepEqual(errors, []);
  assert.deepEqual(
    queriedCollections,
    expectedIndexes.map(({ collectionName }) => collectionName)
  );
});
