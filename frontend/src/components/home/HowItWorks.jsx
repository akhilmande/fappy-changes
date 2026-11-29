import { FiCompass, FiCreditCard, FiPlayCircle, FiShield, FiUnlock } from "react-icons/fi";

const STEPS = [
  {
    number: "01",
    title: "Discover Creators",
    description:
      "Explore verified talent across art, fitness, music, gaming, and lifestyle. Filter by trending status, review ratings, and preview free streams.",
    icon: FiCompass,
    badgeColor: "from-purple-500 to-indigo-500",
  },
  {
    number: "02",
    title: "Subscribe & Connect",
    description:
      "Choose a flat platform membership for unlimited content feeds, or initiate instant private 1-on-1 video and audio calls with prepaid points.",
    icon: FiCreditCard,
    badgeColor: "from-pink-500 to-rose-500",
  },
  {
    number: "03",
    title: "Access Exclusive Content",
    description:
      "Enjoy unlocked 4K photo and video drops, participate in live broadcasts, send virtual gifts, and connect directly through real-time direct messages.",
    icon: FiUnlock,
    badgeColor: "from-emerald-500 to-teal-500",
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="py-12 lg:py-16">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wider uppercase bg-purple-500/10 text-purple-400 border border-purple-500/20 mb-3">
          <span>Simple 3-Step Process</span>
        </div>
        <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
          How Fappy Works
        </h2>
        <p className="text-sm sm:text-base text-[var(--muted-text)] mt-2">
          A seamless bridge between world-class creators and their most passionate supporters.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 relative">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;

          return (
            <div
              key={step.number}
              className="card relative flex flex-col p-6 sm:p-7 rounded-2xl border border-[var(--border-main)] bg-[var(--surface-main)] hover:border-purple-500/40 transition-all duration-300 shadow-sm group"
            >
              {/* Step Number & Icon */}
              <div className="flex items-center justify-between mb-6">
                <div
                  className={`w-12 h-12 rounded-xl bg-gradient-to-tr ${step.badgeColor} flex items-center justify-center text-white shadow-md group-hover:scale-105 transition-transform`}
                >
                  <Icon className="w-6 h-6" />
                </div>

                <span className="text-3xl font-black text-[var(--muted-text)] opacity-40 font-mono">
                  {step.number}
                </span>
              </div>

              {/* Title & Description */}
              <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2 group-hover:text-purple-300 transition-colors">
                {step.title}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--muted-text)] leading-relaxed">
                {step.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default HowItWorks;
