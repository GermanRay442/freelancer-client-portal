
import Link from "next/link";

const features = [
  {
    icon: "👥",
    title: "Client Management",
    description:
      "Keep client information organized and accessible whenever you need it.",
  },
  {
    icon: "📁",
    title: "Project Tracking",
    description:
      "Organize projects, monitor progress, and stay focused on your work.",
  },
  {
    icon: "🧾",
    title: "Invoice Management",
    description:
      "Manage invoices and keep track of outstanding payments.",
  },
  {
    icon: "📅",
    title: "Deadline Tracking",
    description:
      "Stay on top of important dates and upcoming deliverables.",
  },
];

export default function Home() {
  return (
    <main className="landing-page">
      <section className="hero-section">
        <div className="hero-content">
          <span className="hero-label">
            YOUR WORKSPACE, SIMPLIFIED
          </span>

          <h1>
            Manage your freelance
            <br />
            business with
            <span className="hero-highlight"> confidence.</span>
          </h1>

          <p className="hero-description">
            A smarter way to manage clients, organize projects,
            track invoices, and never miss a deadline.
            Everything you need in one workspace.
          </p>

          <div className="hero-buttons">
            <Link href="/register" className="btn btn-primary">
              Get Started Free →
            </Link>

            <Link href="/dashboard" className="btn btn-outline">
              Explore Dashboard
            </Link>
          </div>

          <div className="hero-note">
            Built for freelancers and independent professionals.
          </div>
        </div>

        <div className="hero-preview">
          <div className="preview-top">
            <div>
              <span className="preview-eyebrow">OVERVIEW</span>
              <h3>Workspace Dashboard</h3>
            </div>
            <span className="preview-tag">Preview</span>
          </div>

          <div className="preview-stats">
            <div className="preview-stat">
              <span>Active Projects</span>
              <strong>12</strong>
              <small>In progress</small>
            </div>

            <div className="preview-stat">
              <span>Total Clients</span>
              <strong>08</strong>
              <small>Managed clients</small>
            </div>

            <div className="preview-stat">
              <span>Invoices</span>
              <strong>05</strong>
              <small>Payment records</small>
            </div>

            <div className="preview-stat">
              <span>Deadlines</span>
              <strong>03</strong>
              <small>Upcoming tasks</small>
            </div>
          </div>

          <div className="preview-activity">
            <div className="activity-heading">
              <h4>Project Overview</h4>
              <span>Sample data</span>
            </div>

            <div className="activity-row">
              <span>Website Redesign</span>
              <span className="activity-status progress">
                In Progress
              </span>
            </div>

            <div className="activity-row">
              <span>Brand Identity</span>
              <span className="activity-status completed">
                Completed
              </span>
            </div>

            <div className="activity-row">
              <span>Mobile App UI</span>
              <span className="activity-status pending">
                Pending
              </span>
            </div>
          </div>

          <p className="preview-disclaimer">
            Illustrative dashboard preview
          </p>
        </div>
      </section>

      <section className="features-section">
        <div className="section-heading">
          <span className="section-label">WHAT YOU CAN DO</span>
          <h2>Everything you need to stay organized</h2>
          <p>
            Manage your freelance workflow with essential tools
            designed to make your work easier.
          </p>
        </div>

        <div className="features-grid">
          {features.map((feature) => (
            <div className="feature-card" key={feature.title}>
              <div className="feature-icon">{feature.icon}</div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-cta">
        <h2>Ready to organize your freelance work?</h2>
        <p>
          Create your workspace and start managing your business
          more efficiently.
        </p>

        <Link href="/register" className="btn btn-primary">
          Create Your Account →
        </Link>
      </section>

      <footer className="landing-footer">
        <span>Freelancer Client Portal</span>
        <span>Built for a more organized workflow.</span>
      </footer>
    </main>
  );
}
