const logServerError = (context, error) => {
  const metadata = {
    name: typeof error?.name === "string" ? error.name : "Error"
  };
  if (typeof error?.code === "string" || typeof error?.code === "number") {
    metadata.code = error.code;
  }
  console.error(context, metadata);
};

module.exports = { logServerError };
