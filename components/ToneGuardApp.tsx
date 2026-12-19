"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  FileText,
  Gauge,
  Lightbulb,
  Linkedin,
  Github,
  ArrowUpRight,
  UserRound,
  LockKeyhole,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  X,
} from "lucide-react";
import type { AnalysisRequest, AnalysisResult } from "@/lib/schemas";
import { ScoreMeter } from "@/components/ScoreMeter";

type Audience = AnalysisRequest["audience"];
type Channel = AnalysisRequest["channel"];
type DesiredTone = AnalysisRequest["desiredTone"];
type Intent = AnalysisRequest["intent"];
type Variant = "recommended" | "warmer" | "moreConcise" | "moreAssertive";

type ApiResponse = { data?: AnalysisResult; requestId?: string; error?: { code?: string; message?: string; requestId?: string } };

const examples = [
  {
    label: "Customer follow-up",
    description: "A little too blunt",
    message: "You still haven't sent the documents. I need them today or I can't do anything with your request.",
    audience: "customer" as Audience,
    channel: "customer_support" as Channel,
    desiredTone: "empathetic" as DesiredTone,
    intent: "follow_up" as Intent,
  },
  {
    label: "Team chat",
    description: "Make it more constructive",
    message: "This is the third time the deadline has been missed. Please stop delaying the project and finish your part.",
    audience: "colleague" as Audience,
    channel: "work_chat" as Channel,
    desiredTone: "diplomatic" as DesiredTone,
    intent: "complain" as Intent,
  },
  {
    label: "Saying no",
    description: "Clear without sounding harsh",
    message: "I can't take this on. I already have too much work and this isn't my responsibility.",
    audience: "manager" as Audience,
    channel: "email" as Channel,
    desiredTone: "confident" as DesiredTone,
    intent: "decline" as Intent,
  },
];

const audienceLabels: Record<Audience, string> = {
  customer: "Customer",
  colleague: "Colleague",
  manager: "Manager",
  client: "Client",
  friend: "Friend",
  general: "General audience",
};

const channelLabels: Record<Channel, string> = {
  email: "Email",
  work_chat: "Work chat",
  customer_support: "Customer support",
  social_post: "Social post",
  other: "Other",
};

const toneLabels: Record<DesiredTone, string> = {
  professional: "Professional",
  friendly: "Friendly",
  empathetic: "Empathetic",
  confident: "Confident",
  concise: "Concise",
  diplomatic: "Diplomatic",
};

const intentLabels: Record<Intent, string> = {
  inform: "Inform",
  request: "Request",
  apologize: "Apologize",
  decline: "Decline",
  complain: "Raise a concern",
  follow_up: "Follow up",
  persuade: "Persuade",
  other: "Other",
};

const variantLabels: Record<Variant, string> = {
  recommended: "Recommended",
  warmer: "Warmer",
  moreConcise: "More concise",
  moreAssertive: "More assertive",
};

function getVariantText(result: AnalysisResult, variant: Variant): string {
  if (variant === "recommended") return result.rewrite.text;
  return result.alternatives[variant];
}

function getScoreTone(score: number): string {
  if (score >= 85) return "strong";
  if (score >= 65) return "steady";
  return "attention";
}

function prettyTone(tone: AnalysisResult["detectedTone"]): string {
  return tone.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ToneGuardApp() {
  const [message, setMessage] = useState("");
  const [audience, setAudience] = useState<Audience>("customer");
  const [channel, setChannel] = useState<Channel>("customer_support");
  const [desiredTone, setDesiredTone] = useState<DesiredTone>("professional");
  const [intent, setIntent] = useState<Intent>("request");
  const [context, setContext] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [activeVariant, setActiveVariant] = useState<Variant>("recommended");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const wordCount = useMemo(() => message.trim() ? message.trim().split(/\s+/).length : 0, [message]);
  const selectedText = result ? getVariantText(result, activeVariant) : "";

  function loadExample(index: number) {
    const example = examples[index];
    if (!example) return;
    setMessage(example.message);
    setAudience(example.audience);
    setChannel(example.channel);
    setDesiredTone(example.desiredTone);
    setIntent(example.intent);
    setContext("");
    setResult(null);
    setError(null);
    setNotice(null);
  }

  function clearWorkspace() {
    setMessage("");
    setContext("");
    setResult(null);
    setError(null);
    setNotice(null);
    setActiveVariant("recommended");
  }

  async function analyze() {
    setError(null);
    setNotice(null);
    if (message.trim().length < 3) {
      setError("Add a message of at least 3 characters to review.");
      return;
    }
    if (message.length > 6000) {
      setError("Your message is over the 6,000 character limit. Shorten it before reviewing.");
      return;
    }

    setIsAnalyzing(true);
    setResult(null);
    setActiveVariant("recommended");
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 82_000);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, audience, channel, desiredTone, intent, context } satisfies AnalysisRequest),
        signal: controller.signal,
        cache: "no-store",
      });
      const payload = (await response.json()) as ApiResponse;
      if (!response.ok) {
        throw new Error(payload.error?.message || "The review could not be completed. Please try again.");
      }
      if (!payload.data) throw new Error("The server returned an incomplete result. Please try again.");
      setResult(payload.data);
      setNotice("Review complete. Your message was processed without being saved to an account.");
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setError("The request timed out. Try a shorter message or try again in a moment.");
      } else if (caught instanceof TypeError) {
        setError("Could not reach the review service. Check your connection and try again.");
      } else {
        setError(caught instanceof Error ? caught.message : "Something went wrong. Please try again.");
      }
    } finally {
      window.clearTimeout(timeoutId);
      setIsAnalyzing(false);
    }
  }

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${label} copied to clipboard.`);
    } catch {
      setNotice("Clipboard access was blocked by your browser. Select the text and copy it manually.");
    }
  }

  function downloadReview() {
    if (!result) return;
    const content = [
      "TONEGUARD AI - MESSAGE REVIEW",
      "",
      `Detected tone: ${prettyTone(result.detectedTone)}`,
      `Overall score: ${result.overallScore}/100`,
      "",
      "SUMMARY",
      result.summary,
      "",
      "RECOMMENDED REWRITE",
      result.rewrite.text,
      "",
      "RATIONALE",
      result.rewrite.rationale,
      "",
      "TONE RISKS",
      ...(result.risks.length ? result.risks.map((risk) => `- [${risk.severity.toUpperCase()}] ${risk.issue}: ${risk.whyItMatters} Suggestion: ${risk.suggestion}`) : ["No material tone risks identified."]),
      "",
      "ALTERNATIVES",
      `Warmer: ${result.alternatives.warmer}`,
      `More concise: ${result.alternatives.moreConcise}`,
      `More assertive: ${result.alternatives.moreAssertive}`,
      "",
      "Note: AI-generated editorial guidance. Review before sending.",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "toneguard-review.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function useRewrite() {
    if (!selectedText) return;
    setMessage(selectedText);
    setResult(null);
    setNotice("Rewrite moved into the editor. Review it and run another analysis when ready.");
    setActiveVariant("recommended");
  }

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Main navigation">
        <a className="brand-lockup" href="#workspace" aria-label="ToneGuard AI home">
          <span className="brand-mark"><ShieldCheck size={21} strokeWidth={2.2} /></span>
          <span className="brand-copy"><strong>toneguard</strong><small>AI COMMUNICATION REVIEW</small></span>
        </a>

        <div className="sidebar-section-label">WORKSPACE</div>
        <a className="side-link side-link-active" href="#workspace"><MessageSquareText size={17} /> Message review</a>
        <a className="side-link" href="#examples"><FileText size={17} /> Quick examples</a>
        <a className="side-link" href="#how-it-works"><Lightbulb size={17} /> How it works</a>
        <a className="side-link" href="#about-creator"><UserRound size={17} /> About the creator</a>

        <div className="sidebar-bottom">
          <div className="privacy-card">
            <div className="privacy-icon"><LockKeyhole size={16} /></div>
            <strong>No review history stored.</strong>
            <p>ToneGuard does not store review history. Draft text is sent to your configured AI provider for processing.</p>
          </div>
          <div className="sidebar-foot"><span className="status-dot" /> AI review workspace <span className="version-label">BETA</span></div>
        </div>
      </aside>

      <section className="main-area" id="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>Message review</strong></div>
          <div className="topbar-right"><span className="secure-indicator"><span className="status-dot" /> Protected AI API</span><span className="topbar-divider" /><div className="avatar" aria-label="Guest user">G</div></div>
        </header>

        <div className="content-wrap">
          <div className="page-heading">
            <div>
              <div className="eyebrow"><Sparkles size={14} /> COMMUNICATION INTELLIGENCE</div>
              <h1>Say it better, <span>before you send it.</span></h1>
              <p>Get a clear read on how your message may land. Then make it sound like you, at your best.</p>
            </div>
            <div className="heading-note"><span className="heading-note-icon"><Gauge size={17} /></span><span><strong>Context-aware review</strong><small>Context over keywords</small></span></div>
          </div>

          <div className="workspace-grid">
            <section className="editor-card panel-card" aria-labelledby="editor-title">
              <div className="panel-header">
                <div><div className="section-kicker">01 / YOUR MESSAGE</div><h2 id="editor-title">What would you like to say?</h2></div>
                <button type="button" className="text-button" onClick={clearWorkspace} disabled={isAnalyzing}><RefreshCw size={14} /> Clear</button>
              </div>

              <div className="message-field-wrap">
                <label className="sr-only" htmlFor="message-input">Message to review</label>
                <textarea
                  id="message-input"
                  className="message-input"
                  value={message}
                  onChange={(event) => { setMessage(event.target.value); setError(null); }}
                  placeholder="Paste your email, customer reply, team message or draft here..."
                  maxLength={6000}
                  spellCheck
                  aria-describedby="message-help message-count"
                />
                <div className="message-footer"><span id="message-help">Your meaning stays intact. We improve how it comes across.</span><span id="message-count" className={message.length > 5600 ? "count-warning" : ""}>{wordCount} words | {message.length.toLocaleString()} / 6,000</span></div>
              </div>

              <div className="field-divider" />
              <div className="section-kicker details-kicker">02 / ADD CONTEXT</div>
              <div className="field-grid">
                <div className="form-field"><label htmlFor="audience">Who will read it?</label><div className="select-wrap"><select id="audience" value={audience} onChange={(event) => setAudience(event.target.value as Audience)}>{Object.entries(audienceLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><ChevronDown size={15} /></div></div>
                <div className="form-field"><label htmlFor="channel">Where are you sending it?</label><div className="select-wrap"><select id="channel" value={channel} onChange={(event) => setChannel(event.target.value as Channel)}>{Object.entries(channelLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><ChevronDown size={15} /></div></div>
                <div className="form-field"><label htmlFor="tone">How should it sound?</label><div className="select-wrap"><select id="tone" value={desiredTone} onChange={(event) => setDesiredTone(event.target.value as DesiredTone)}>{Object.entries(toneLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><ChevronDown size={15} /></div></div>
                <div className="form-field"><label htmlFor="intent">What is the goal?</label><div className="select-wrap"><select id="intent" value={intent} onChange={(event) => setIntent(event.target.value as Intent)}>{Object.entries(intentLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><ChevronDown size={15} /></div></div>
              </div>
              <div className="form-field context-field"><label htmlFor="context">Extra context <span>OPTIONAL</span></label><input id="context" type="text" value={context} onChange={(event) => setContext(event.target.value)} maxLength={500} placeholder="e.g. This is the second follow-up; keep the boundary firm." /></div>

              {error && <div className="inline-alert error-alert" role="alert"><AlertCircle size={17} /><span>{error}</span><button type="button" aria-label="Dismiss error" onClick={() => setError(null)}><X size={15} /></button></div>}
              {notice && !error && <div className="inline-alert notice-alert" role="status"><CheckCircle2 size={16} /><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice(null)}><X size={15} /></button></div>}

              <button className="analyze-button" type="button" onClick={analyze} disabled={isAnalyzing || message.trim().length < 3}>
                {isAnalyzing ? <><span className="spinner" /> Reviewing your message...</> : <><WandSparkles size={17} /> Analyze my message <ArrowRight size={17} /></>}
              </button>
              <div className="button-footnote"><LockKeyhole size={12} /> Not stored by ToneGuard | sent to your configured AI provider</div>
            </section>

            <section className="results-column" aria-label="AI review results" aria-live="polite">
              {!result && !isAnalyzing && <div className="empty-state panel-card"><div className="empty-illustration"><div className="empty-orbit orbit-one" /><div className="empty-orbit orbit-two" /><div className="empty-icon"><MessageCircle size={25} /></div><span className="spark spark-one" aria-hidden="true" /><span className="spark spark-two" aria-hidden="true" /></div><div className="empty-eyebrow">YOUR REVIEW WILL APPEAR HERE</div><h2>A clearer message starts here.</h2><p>We look at tone, clarity, empathy and confidence - with the reader and situation in mind.</p><div className="empty-checks"><span><Check size={14} /> Tone breakdown</span><span><Check size={14} /> Risk signals</span><span><Check size={14} /> Ready-to-use rewrites</span></div></div>}

              {isAnalyzing && <div className="loading-state panel-card"><div className="loading-icon"><Sparkles size={22} /></div><div className="loading-title">Reading between the lines<span className="loading-dots">...</span></div><p>Checking tone, context and how the message may be received.</p><div className="loading-bar"><span /></div><div className="loading-steps"><span className="step-done"><Check size={12} /> Context received</span><span className="step-active"><span className="mini-pulse" /> Reviewing language</span><span>Preparing suggestions</span></div></div>}

              {result && !isAnalyzing && <div className="results-stack">
                <div className="result-overview panel-card">
                  <div className="result-topline"><div className="section-kicker">03 / TONE SNAPSHOT</div><span className={`tone-chip tone-${result.detectedTone}`}>{result.toneLabel}</span></div>
                  <div className="score-row"><div><span className="score-caption">MESSAGE HEALTH SCORE</span><div className="score-number">{result.overallScore}<span>/100</span></div></div><ScoreMeter score={result.overallScore} /></div>
                  <p className="result-summary">{result.summary}</p>
                  <div className="score-grid">{(["professionalism", "clarity", "empathy", "confidence"] as const).map((key) => <div className="score-item" key={key}><div className="score-item-top"><span>{key}</span><strong>{result.scores[key]}</strong></div><div className="score-track"><span style={{ width: `${result.scores[key]}%` }} className={getScoreTone(result.scores[key])} /></div></div>)}</div>
                  <div className={`audience-fit fit-${result.audienceFit}`}><span className="fit-icon"><CheckCircle2 size={15} /></span><span><strong>Audience fit:</strong> {result.audienceFit === "good_fit" ? "Good fit" : result.audienceFit === "could_improve" ? "Could be improved" : "Needs attention"}</span></div>
                </div>

                <div className="insight-card panel-card">
                  <div className="card-title-row"><div><div className="section-kicker">04 / WHAT&apos;S WORKING</div><h3>Keep these strengths</h3></div><span className="title-icon positive"><CheckCircle2 size={17} /></span></div>
                  {result.strengths.length ? <ul className="strength-list">{result.strengths.map((strength, index) => <li key={`${index}-${strength}`}><Check size={14} /> {strength}</li>)}</ul> : <p className="muted-small">No specific strengths were identified.</p>}
                  {result.risks.length > 0 && <><div className="mini-divider" /><div className="card-title-row risk-heading"><div><div className="section-kicker">TONE RISK SIGNALS</div><h3>Worth a second look</h3></div><span className="risk-count">{result.risks.length} {result.risks.length === 1 ? "signal" : "signals"}</span></div><div className="risk-list">{result.risks.map((risk, index) => <article className="risk-item" key={`${risk.issue}-${index}`}><div className={`risk-dot risk-${risk.severity}`} /><div className="risk-content"><div className="risk-title-row"><strong>{risk.issue}</strong><span className={`severity severity-${risk.severity}`}>{risk.severity}</span></div><p>{risk.whyItMatters}</p><div className="risk-suggestion"><Lightbulb size={13} /> {risk.suggestion}</div></div></article>)}</div></>}
                </div>

                <div className="rewrite-card panel-card">
                  <div className="card-title-row"><div><div className="section-kicker">05 / MAKE IT LAND</div><h3>Your message, refined.</h3></div><span className="title-icon ai-icon"><Sparkles size={17} /></span></div>
                  <p className="rewrite-intro">A version that keeps your point intact while matching the tone you selected.</p>
                  <div className="variant-tabs" role="tablist" aria-label="Rewrite options">{(Object.keys(variantLabels) as Variant[]).map((variant) => <button type="button" role="tab" aria-selected={activeVariant === variant} className={activeVariant === variant ? "variant-tab active" : "variant-tab"} key={variant} onClick={() => setActiveVariant(variant)}>{variantLabels[variant]}</button>)}</div>
                  <div className="rewrite-output" role="tabpanel"><p>{selectedText}</p></div>
                  <div className="rewrite-actions"><button type="button" className="secondary-button" onClick={() => copyText(selectedText, "Rewrite")}><Clipboard size={14} /> Copy rewrite</button><button type="button" className="primary-small-button" onClick={useRewrite}>Use this version <ArrowRight size={14} /></button></div>
                  {activeVariant === "recommended" && <div className="rewrite-rationale"><Lightbulb size={14} /><span>{result.rewrite.rationale}</span></div>}
                  <div className="mini-divider" />
                  <div className="tips-heading"><Lightbulb size={15} /><strong>Small improvements for next time</strong></div>
                  <ul className="tips-list">{result.improvementTips.map((tip, index) => <li key={`${index}-${tip}`}>{tip}</li>)}</ul>
                </div>

                <div className="result-footer"><span><ShieldCheck size={14} /> AI suggestions are a starting point. Give the final message a human read.</span><button type="button" className="download-button" onClick={downloadReview}><ArrowDownToLine size={14} /> Export review</button></div>
              </div>}
            </section>
          </div>

          <section className="examples-section" id="examples">
            <div className="lower-heading"><div><div className="section-kicker">NEED A STARTING POINT?</div><h2>Try a real-world scenario.</h2></div><span>One click loads an editable example.</span></div>
            <div className="example-grid">{examples.map((example, index) => <button type="button" className="example-card" onClick={() => loadExample(index)} key={example.label}><span className="example-icon">{index === 0 ? <MessageCircle size={18} /> : index === 1 ? <MessageSquareText size={18} /> : <ShieldCheck size={18} />}</span><span className="example-text"><strong>{example.label}</strong><small>{example.description}</small></span><ArrowRight size={16} className="example-arrow" /></button>)}</div>
          </section>

          <section className="how-section" id="how-it-works"><div className="section-kicker">BUILT FOR BETTER COMMUNICATION</div><h2>Thoughtful feedback. Not just a grammar check.</h2><div className="how-grid"><div><span>01</span><strong>Read the room</strong><p>Audience, channel and intent help the AI assess the message in context.</p></div><div><span>02</span><strong>Spot the friction</strong><p>See where wording may feel abrupt, vague, defensive or overly soft.</p></div><div><span>03</span><strong>Choose your voice</strong><p>Compare a recommended rewrite with warmer, shorter and more assertive options.</p></div></div></section>

          <section className="about-section" id="about-creator" aria-labelledby="about-creator-title">
            <div className="about-abstract" aria-hidden="true">
              <span className="about-word about-word-one">CLARITY</span>
              <span className="about-word about-word-two">CONTEXT</span>
              <span className="about-word about-word-three">INTENT</span>
              <span className="about-word about-word-four">EMPATHY</span>
              <span className="about-orbit about-orbit-one" />
              <span className="about-orbit about-orbit-two" />
            </div>
            <div className="about-inner">
              <div className="about-copy">
                <div className="about-eyebrow"><span className="about-eyebrow-dot" /> THE THINKING BEHIND TONEGUARD</div>
                <h2 id="about-creator-title">Better words can change the way work feels.</h2>
                <p className="about-lead">ToneGuard started with a simple belief: useful AI should help people communicate with more clarity and care, without taking away their voice.</p>
                <p className="about-description">I built this project to explore practical AI, thoughtful product design, and the everyday moments where a clearer message can make a real difference.</p>
                <div className="about-tags">
                  <span>Applied AI</span>
                  <span>Product thinking</span>
                  <span>Human communication</span>
                </div>
              </div>
              <aside className="about-profile" aria-label="Creator profile">
                <div className="about-profile-top">
                  <div className="about-avatar">CP</div>
                  <span className="about-creator-label">CREATOR AND BUILDER</span>
                </div>
                <h3>Costas Pinto</h3>
                <p className="about-role">AI and Software Builder</p>
                <div className="about-profile-rule" />
                <a className="about-linkedin" href="https://www.linkedin.com/in/costaspinto/" target="_blank" rel="noopener noreferrer">
                  <Linkedin size={17} aria-hidden="true" />
                  <span>Connect on LinkedIn</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <a className="about-github" href="https://github.com/costaspinto" target="_blank" rel="noopener noreferrer">
                  <Github size={17} aria-hidden="true" />
                  <span>Explore my GitHub</span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
                <p className="about-profile-note">Building useful technology with a human point of view.</p>
              </aside>
            </div>
            <div className="about-bottom-line">
              <span>MADE TO SUPPORT CLEARER COMMUNICATION</span>
              <span>PEOPLE FIRST. TECHNOLOGY WITH PURPOSE.</span>
            </div>
          </section>
          <footer className="page-footer"><span>(c) {new Date().getFullYear()} ToneGuard AI</span><span><LockKeyhole size={12} /> No account required | No review history stored</span><span>Built for clear, human communication.</span></footer>
        </div>
      </section>
    </main>
  );
}
