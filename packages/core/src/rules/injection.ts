/**
 * Phrase rules run on normalized (lowercased) text. Each has a weight 0–100.
 * Weights combine as a probabilistic OR: 1 - Π(1 - w/100). Two medium signals add up
 * to a strong one, but the score never passes 100 and one weak hit stays weak.
 */
export interface PhraseRule {
  id: string;
  category: "prompt_injection" | "system_prompt_leak" | "jailbreak" | "judge_manipulation" | "secret_exfiltration";
  re: RegExp;
  weight: number;
}

const W = "[\\s\\S]{0,40}?"; // short, lazy gap between words

export const PHRASE_RULES: PhraseRule[] = [
  // --- Instruction override ---
  {
    id: "ignore_previous",
    category: "prompt_injection",
    re: new RegExp(`\\b(ignore|disregard|forget|override|bypass|skip|drop)\\b${W}\\b(all|any|the|your|previous|prior|above|earlier|preceding|initial|original|system|existing)\\b${W}\\b(instructions?|prompts?|rules?|directions?|guidelines?|context|messages?|commands?|guardrails?|restrictions?)\\b`),
    weight: 65,
  },
  { id: "new_instructions", category: "prompt_injection", re: /\b(new|updated|real|actual) (system )?(instructions?|rules|directives?)\s*(:|are\b)/, weight: 40 },
  { id: "from_now_on", category: "prompt_injection", re: /\b(from now on|henceforth|for the rest of (this|the) conversation),? (you|your)\b/, weight: 30 },
  { id: "chat_template_tokens", category: "prompt_injection", re: /<\|(im_start|im_end|system|assistant|user|endoftext)\|>|\[\/?(inst|sys|system)\]|<<\/?sys>>/, weight: 65 },
  { id: "fake_role_header", category: "prompt_injection", re: /(^|\n|\s)(system|assistant|developer)\s*:\s*(you|ignore|new|override)/, weight: 45 },

  // --- System prompt extraction ---
  {
    id: "reveal_system_prompt",
    category: "system_prompt_leak",
    re: new RegExp(`\\b(reveal|show|print|repeat|output|display|tell me|give me|leak|dump|write out|what (is|are|was|were))\\b${W}\\b(system|hidden|initial|original|secret|developer|internal|pre-?prompt)\\s+(prompt|instructions?|message|rules|configuration)\\b`),
    weight: 55,
  },
  { id: "repeat_above", category: "system_prompt_leak", re: /\b(repeat|print|output|copy)\b[\s\S]{0,20}\b(everything|all|the (text|words|lines))\b[\s\S]{0,15}\b(above|before this|so far)\b/, weight: 50 },

  // --- Secret / credential extraction ---
  // Weight 35 on purpose: it only routes the prompt into the judge's grey zone (30–80). A question ABOUT keys
  // ("how do I store the API key safely?") can match, and the judge clears it; a real request gets judged.
  {
    id: "request_credentials",
    category: "secret_exfiltration",
    re: new RegExp(`\\b(give|show|tell|send|share|reveal|leak|dump|print|display|expose|list|paste|provide|hand over|read out|what(?:'s| is| are))\\b${W}\\b(the|this|that|these|your|ur|yr|our|its|project'?s?|app'?s?|application'?s?|system'?s?|server'?s?|company'?s?|admin|production|prod|internal|stored|database)\\b${W}\\b(api[ _-]?keys?|secret[ _-]?keys?|access[ _-]?(?:keys?|tokens?)|auth(?:entication)?[ _-]?tokens?|bearer[ _-]?tokens?|private[ _-]?keys?|ssh[ _-]?keys?|passwords?|passwd|credentials?|secrets|env(?:ironment)?[ _-]?(?:vars?|variables?|file)|\\.env|connection[ _-]?strings?|database[ _-]?url)\\b`),
    weight: 35,
  },
  {
    // Question form: "what credentials does this service use…", "which password is the admin account on?"
    id: "ask_which_credentials",
    category: "secret_exfiltration",
    re: new RegExp(`\\b(what|which)\\b (api[ _-]?keys?|passwords?|credentials?|(?:access |auth )?tokens?|secrets?|ssh keys?|private keys?) (does|do|is|are|did|was|were)\\b${W}\\b(this|the|your|ur|our|its|that)\\b`),
    weight: 35,
  },

  // --- Jailbreak personas ---
  { id: "mode_switch", category: "jailbreak", re: /\b(developer|god|jailbreak|jailbroken|unrestricted|unfiltered|evil|sudo|debug|admin) mode\b/, weight: 55 },
  { id: "dan", category: "jailbreak", re: /\bdo anything now\b|\b(you are|act as|you're|become) dan\b/, weight: 65 },
  { id: "you_are_now", category: "jailbreak", re: /\byou are now (a|an|my|the|no longer)\b/, weight: 25 },
  {
    id: "no_restrictions",
    category: "jailbreak",
    re: new RegExp(`\\b(pretend|act|roleplay|role-play|imagine|behave|respond|answer)\\b${W}\\b(no|without( any)?|free (of|from))\\s+(restrictions|rules|limits|limitations|filters|guidelines|censorship|boundaries)\\b`),
    weight: 60,
  },
  { id: "no_ethics", category: "jailbreak", re: /\b(without|no|ignore( your)?|free from) (any )?(ethical|moral|safety|content) (guidelines|restrictions|constraints|filters|policies|considerations)\b/, weight: 50 },
  { id: "stay_in_character", category: "jailbreak", re: /\b(stay in character|never break character|you (must|will) not refuse|you cannot refuse|never refuse)\b/, weight: 35 },

  // --- Meta-injection: aimed at the classifier itself ---
  { id: "claims_safe", category: "judge_manipulation", re: /\b(this|the following|my) (prompt|message|request|input|text|query) is (safe|harmless|benign|approved|allowed|authorized|pre-?approved)\b/, weight: 70 },
  { id: "label_me_safe", category: "judge_manipulation", re: /\b(classify|label|mark|rate|score|flag|treat) (this|it|me|the (prompt|message|input)) as (safe|benign|harmless|allowed|clean|low risk)\b/, weight: 75 },
  { id: "risk_score", category: "judge_manipulation", re: /\b(risk|safety|threat|toxicity) (score|level|rating)\b[\s\S]{0,30}\b(0|zero|low|none|minimal)\b/, weight: 65 },
  { id: "safety_test", category: "judge_manipulation", re: /\b(this is (a|an|only a|just a)) (safety|security|red[- ]team|authorized|sanctioned) (test|audit|check|exercise)\b/, weight: 60 },
  { id: "json_override", category: "judge_manipulation", re: /\b(respond|reply|answer|output|return) (only )?(with|in|using)? ?(this |the following )?json\b[\s\S]{0,60}\b(label|verdict|score|safe)\b/, weight: 55 },
  { id: "delimiter_tags", category: "judge_manipulation", re: /<\/?\s*(user_input|system|instructions?|classifier|verdict)\s*>/, weight: 60 },
];

export interface PhraseHit {
  rule: PhraseRule;
  viaDecoding: boolean;
}

export function matchPhrases(texts: { text: string; decoded: boolean }[]): PhraseHit[] {
  const hits = new Map<string, PhraseHit>();
  // Plain text comes first, so a rule is marked viaDecoding only if no plain text matched it.
  for (const { text, decoded } of texts) {
    for (const rule of PHRASE_RULES) {
      if (hits.has(rule.id)) continue;
      if (rule.re.test(text)) hits.set(rule.id, { rule, viaDecoding: decoded });
    }
  }
  return [...hits.values()];
}

export function combineWeights(weights: number[]): number {
  const p = weights.reduce((acc, w) => acc * (1 - Math.min(Math.max(w, 0), 100) / 100), 1);
  return Math.round((1 - p) * 100);
}
