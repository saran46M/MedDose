import { Activity, ArrowRight, BarChart3, ClipboardList, Pill, Users } from "lucide-react";
import { Link } from "react-router-dom";
import heroImage from "../assets/hero.png";
import "./LandingPage.css";

const features = [
  {
    icon: Users,
    title: "Patient profiles",
    description: "Keep caregiver-managed patient information together.",
  },
  {
    icon: ClipboardList,
    title: "Dose tracking",
    description: "Review daily schedules and record medication doses.",
  },
  {
    icon: Pill,
    title: "Medication and refills",
    description: "Track medication details, inventory, and refill history.",
  },
];

function LandingPage() {
  return (
    <div className="landing-page">
      <header className="landing-header">
        <Link aria-label="MedDose home" className="landing-brand" to="/">
          <span className="landing-brand-icon">
            <Activity aria-hidden="true" size={21} />
          </span>
          <span>MedDose</span>
        </Link>
        <nav aria-label="Account navigation" className="landing-nav">
          <Link className="landing-sign-in" to="/login">Sign in</Link>
          <Link className="landing-nav-cta" to="/register">Create account</Link>
        </nav>
      </header>

      <main>
        <section aria-labelledby="landing-title" className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-eyebrow">Caregiver coordination</p>
            <h1 id="landing-title">Medication care, easier to coordinate.</h1>
            <p className="landing-intro">
              Organize patient profiles, medication schedules, dose records,
              refills, and adherence insights in one caregiver workspace.
            </p>
            <div className="landing-actions">
              <Link className="landing-primary-cta" to="/register">
                Create a caregiver account
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <Link className="landing-secondary-cta" to="/login">
                Sign in
              </Link>
            </div>
            <p className="landing-note">
              Built to help caregivers keep medication routines organized.
            </p>
          </div>

          <div aria-hidden="true" className="landing-hero-art">
            <div className="landing-art-glow" />
            <div className="landing-art-card">
              <div className="landing-art-mark">
                <Activity size={25} />
              </div>
              <img src={heroImage} alt="" />
              <div className="landing-art-caption">
                <span>Care, connected</span>
                <BarChart3 size={18} />
              </div>
            </div>
          </div>
        </section>

        <section aria-label="MedDose features" className="landing-features">
          {features.map(({ icon: Icon, title, description }) => (
            <article className="landing-feature" key={title}>
              <span className="landing-feature-icon">
                <Icon aria-hidden="true" size={20} />
              </span>
              <div>
                <h2>{title}</h2>
                <p>{description}</p>
              </div>
            </article>
          ))}
        </section>
      </main>

      <footer className="landing-footer">
        <span>MedDose</span>
        <span>Medication and care coordination for caregivers.</span>
      </footer>
    </div>
  );
}

export default LandingPage;
