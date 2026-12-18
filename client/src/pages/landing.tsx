import { useWallet } from "@/lib/wallet";
import { useLocation } from "wouter";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Shield, Lock, Eye, ArrowRight, Wallet, Zap, CheckCircle2, Network, FileCheck, ScanLine } from "lucide-react";
import { SiEthereum } from "react-icons/si";
import { motion } from "framer-motion";

const fadeUp = {
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
};

const stagger = {
  animate: { transition: { staggerChildren: 0.08 } },
};

export default function Landing() {
  const { isConnected, isConnecting, connect } = useWallet();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (isConnected) navigate("/dashboard");
  }, [isConnected, navigate]);

  // RainbowKit's modal handles wallet selection (MetaMask, WalletConnect,
  // Coinbase, Rainbow, Rabby, injected, etc.) and the "no wallet installed"
  // case on its own — so we just delegate.
  const handleConnectClick = () => {
    connect();
  };

  return (
    <div className="min-h-screen bg-background text-foreground relative">
      {/* ── Global dot-grid background (light mode only) ── */}
      <div
        className="fixed inset-0 pointer-events-none z-0 opacity-[0.4] dark:opacity-[0.07]"
        style={{
          backgroundImage: "radial-gradient(circle, hsl(var(--primary) / 0.15) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />
      {/* ── Soft gradient washes ── */}
      <div className="fixed top-0 left-0 w-full h-[60vh] pointer-events-none z-0 bg-gradient-to-b from-primary/[0.04] via-primary/[0.02] to-transparent dark:from-primary/[0.03] dark:via-transparent" />
      <div className="fixed bottom-0 right-0 w-[50vw] h-[50vh] pointer-events-none z-0 rounded-full bg-primary/[0.03] blur-[150px] dark:bg-primary/[0.02]" />
      <div className="fixed top-[30%] left-[-10%] w-[40vw] h-[40vh] pointer-events-none z-0 rounded-full bg-chart-3/[0.03] blur-[120px] dark:bg-chart-3/[0.015]" />

      {/* ── Navbar ── */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-border/50 bg-background/70 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-6 h-14">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
              <Shield className="w-3.5 h-3.5 text-primary" />
            </div>
            <span className="font-serif font-bold text-lg tracking-tight">Krydo</span>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Button
              size="sm"
              onClick={handleConnectClick}
              disabled={isConnecting}
              data-testid="button-hero-connect"
              className="rounded-lg"
            >
              <SiEthereum className="w-3.5 h-3.5 mr-1.5" />
              {isConnecting ? "Signing in..." : "Connect Wallet"}
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* ── Hero ── */}
        <section className="relative overflow-hidden pt-14">
          {/* Hero gradient glow */}
          <div className="absolute inset-0 bg-gradient-to-b from-primary/[0.06] via-primary/[0.02] to-transparent dark:from-primary/[0.03] dark:via-transparent pointer-events-none" />
          <div className="absolute top-10 left-1/2 -translate-x-1/2 w-[800px] h-[800px] rounded-full bg-primary/[0.07] dark:bg-primary/[0.04] blur-[150px] pointer-events-none" />
          <div className="absolute top-40 right-[10%] w-[300px] h-[300px] rounded-full bg-chart-2/[0.05] dark:bg-chart-2/[0.02] blur-[100px] pointer-events-none" />

          <div className="relative max-w-6xl mx-auto px-6 pt-24 pb-16 md:pt-36 md:pb-24">
            <motion.div
              className="max-w-3xl mx-auto text-center"
              variants={stagger}
              initial="initial"
              animate="animate"
            >
              <motion.div variants={fadeUp} className="mb-5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-primary/8 text-primary border border-primary/15">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  Live on Ethereum Sepolia
                </span>
              </motion.div>

              <motion.h1
                className="font-serif text-4xl md:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.08] mb-5"
                variants={fadeUp}
              >
                Prove anything.
                <br />
                <span className="text-primary">Reveal nothing.</span>
              </motion.h1>

              <motion.p
                className="text-base md:text-lg text-muted-foreground max-w-xl mx-auto mb-8 leading-relaxed"
                variants={fadeUp}
              >
                Zero-knowledge identity infrastructure on Ethereum.
                Institutions issue credentials. Users prove facts.
                No sensitive data ever leaves your wallet.
              </motion.p>

              <motion.div
                className="flex flex-wrap items-center justify-center gap-3"
                variants={fadeUp}
              >
                <Button
                  size="lg"
                  onClick={handleConnectClick}
                  disabled={isConnecting}
                  data-testid="button-cta-connect"
                  className="rounded-xl h-11 px-6"
                >
                  <SiEthereum className="w-4 h-4 mr-2" />
                  {isConnecting ? "Signing in..." : "Get Started"}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => navigate("/verify")}
                  data-testid="button-cta-verify"
                  className="rounded-xl h-11 px-6"
                >
                  <Eye className="w-4 h-4 mr-2" />
                  Verify a Credential
                </Button>
              </motion.div>
            </motion.div>
          </div>

          {/* Stats strip */}
          <motion.div
            className="relative border-t border-border/50 bg-card/50 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.6 }}
          >
            <div className="max-w-4xl mx-auto px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8">
              {[
                { value: "<100ms", label: "Proof generation" },
                { value: "6", label: "ZK proof types" },
                { value: "$0.08", label: "Verification cost" },
                { value: "154", label: "Unit tests" },
              ].map((stat) => (
                <div key={stat.label} className="text-center">
                  <div className="font-serif font-bold text-xl md:text-2xl text-foreground">{stat.value}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{stat.label}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </section>

        {/* ── How it works ── */}
        <section className="relative max-w-6xl mx-auto px-6 py-20 md:py-28">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-14"
          >
            <h2 className="font-serif text-2xl md:text-3xl font-bold mb-3">How it works</h2>
            <p className="text-muted-foreground text-sm max-w-md mx-auto">
              Three steps. No documents exchanged. No data stored.
            </p>
          </motion.div>

          <motion.div
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
            variants={stagger}
            initial="initial"
            whileInView="animate"
            viewport={{ once: true }}
          >
            {[
              {
                step: "01",
                icon: FileCheck,
                title: "Credential Issued",
                desc: "A bank, employer, or institution issues a verifiable credential directly to your Ethereum wallet.",
                color: "text-chart-1",
                bg: "bg-chart-1/8",
                border: "border-chart-1/15",
              },
              {
                step: "02",
                icon: Lock,
                title: "ZK Proof Generated",
                desc: "You generate a zero-knowledge proof — \"income above 50K\" — without exposing the actual number.",
                color: "text-chart-3",
                bg: "bg-chart-3/8",
                border: "border-chart-3/15",
              },
              {
                step: "03",
                icon: ScanLine,
                title: "Instantly Verified",
                desc: "The verifier scans a QR code and gets a cryptographic yes or no. Never the raw data.",
                color: "text-chart-4",
                bg: "bg-chart-4/8",
                border: "border-chart-4/15",
              },
            ].map((item) => (
              <motion.div
                key={item.step}
                variants={fadeUp}
                className="group relative p-6 rounded-xl border border-border/60 bg-card/50 hover:bg-card hover:border-border transition-all duration-300"
              >
                <span className="absolute top-5 right-5 font-mono text-xs text-muted-foreground/40 font-bold">
                  {item.step}
                </span>
                <div className={`w-10 h-10 rounded-lg ${item.bg} border ${item.border} flex items-center justify-center mb-4`}>
                  <item.icon className={`w-5 h-5 ${item.color}`} />
                </div>
                <h3 className="font-serif font-semibold text-base mb-2">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </motion.div>
        </section>

        {/* ── Features ── */}
        <section className="relative border-t border-border/50 bg-muted/30 dark:bg-card/30">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-28">
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="text-center mb-14"
            >
              <h2 className="font-serif text-2xl md:text-3xl font-bold mb-3">Built different</h2>
              <p className="text-muted-foreground text-sm max-w-md mx-auto">
                Sigma protocols on secp256k1 — the same curve your wallet already uses
              </p>
            </motion.div>

            <motion.div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
              variants={stagger}
              initial="initial"
              whileInView="animate"
              viewport={{ once: true }}
            >
              {[
                {
                  icon: Shield,
                  title: "No Trusted Setup",
                  desc: "Unlike SNARKs, our sigma protocols require no ceremony. No toxic waste. No trust assumptions.",
                },
                {
                  icon: Zap,
                  title: "Sub-100ms Proofs",
                  desc: "Proofs generate in 40–94ms in the browser. No server round-trip needed.",
                },
                {
                  icon: Wallet,
                  title: "Self-Sovereign",
                  desc: "Every action is wallet-signed via MetaMask. You own your credentials — fully.",
                },
                {
                  icon: Network,
                  title: "On-Chain Anchoring",
                  desc: "Credential hashes and audit events anchored on Ethereum for tamper-proof verification.",
                },
                {
                  icon: Eye,
                  title: "Public Verification",
                  desc: "Anyone can verify a proof via QR code. No account, no login, no special access.",
                },
                {
                  icon: CheckCircle2,
                  title: "W3C Compliant",
                  desc: "Follows Verifiable Credentials 2.0 data model. Standards-first, not proprietary.",
                },
              ].map((item) => (
                <motion.div
                  key={item.title}
                  variants={fadeUp}
                  className="p-5 rounded-xl border border-border/60 bg-background/80 dark:bg-background/50 hover:border-border transition-colors duration-300"
                >
                  <item.icon className="w-4.5 h-4.5 text-primary mb-3" />
                  <h4 className="font-serif font-semibold text-sm mb-1.5">{item.title}</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ── Trust Architecture ── */}
        <section className="relative border-t border-border/50">
          <div className="max-w-6xl mx-auto px-6 py-20 md:py-28">
            <motion.div
              initial={{ opacity: 0 }}
              whileInView={{ opacity: 1 }}
              viewport={{ once: true }}
              className="text-center mb-14"
            >
              <h2 className="font-serif text-2xl md:text-3xl font-bold mb-3">Trust hierarchy</h2>
              <p className="text-muted-foreground text-sm max-w-md mx-auto">
                Four roles, enforced by smart contracts on Ethereum
              </p>
            </motion.div>

            <motion.div
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              variants={stagger}
              initial="initial"
              whileInView="animate"
              viewport={{ once: true }}
            >
              {[
                {
                  icon: Network,
                  title: "Root Authority",
                  desc: "Deploys contracts and governs the network",
                  color: "text-chart-5",
                  bg: "bg-chart-5/8",
                  border: "border-chart-5/15",
                },
                {
                  icon: Shield,
                  title: "Issuers",
                  desc: "Trusted institutions that issue credentials",
                  color: "text-chart-1",
                  bg: "bg-chart-1/8",
                  border: "border-chart-1/15",
                },
                {
                  icon: Wallet,
                  title: "Users",
                  desc: "Wallet holders who own and prove credentials",
                  color: "text-chart-3",
                  bg: "bg-chart-3/8",
                  border: "border-chart-3/15",
                },
                {
                  icon: Eye,
                  title: "Verifiers",
                  desc: "Anyone who verifies proofs — no account needed",
                  color: "text-chart-4",
                  bg: "bg-chart-4/8",
                  border: "border-chart-4/15",
                },
              ].map((item) => (
                <motion.div
                  key={item.title}
                  variants={fadeUp}
                  className="p-5 rounded-xl border border-border/60 bg-card/50 hover:bg-card hover:border-border transition-all duration-300"
                >
                  <div className={`w-9 h-9 rounded-lg ${item.bg} border ${item.border} flex items-center justify-center mb-3`}>
                    <item.icon className={`w-4 h-4 ${item.color}`} />
                  </div>
                  <h4 className="font-serif font-semibold text-sm mb-1">{item.title}</h4>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
                </motion.div>
              ))}
            </motion.div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section className="relative border-t border-border/50 bg-muted/30 dark:bg-card/30">
          <div className="max-w-6xl mx-auto px-6 py-20">
            <motion.div
              className="text-center"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="font-serif text-2xl md:text-3xl font-bold mb-3">
                Ready to prove without revealing?
              </h2>
              <p className="text-muted-foreground text-sm max-w-md mx-auto mb-8">
                Connect your wallet to start issuing and verifying credentials with zero-knowledge proofs.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <Button
                  size="lg"
                  onClick={handleConnectClick}
                  disabled={isConnecting}
                  className="rounded-xl h-11 px-6"
                >
                  <SiEthereum className="w-4 h-4 mr-2" />
                  {isConnecting ? "Signing in..." : "Connect Wallet"}
                  <ArrowRight className="w-4 h-4 ml-2" />
                </Button>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── Footer ── */}
        <footer className="border-t border-border/50">
          <div className="max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded bg-primary/10 flex items-center justify-center">
                <Shield className="w-3 h-3 text-primary" />
              </div>
              <span className="font-serif font-semibold text-sm">Krydo</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Zero-knowledge identity infrastructure on Ethereum
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
}
