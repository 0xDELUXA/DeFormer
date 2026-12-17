/* DeFormer project page: all copy and numbers. site.js renders them. */
window.DEFORMER_CONTENT = {
  site: {
    brand: "DeFormer",
    title: "DeFormer: Latent-Based Music Source Separation Beyond Four Stems",
    authors: [
      { name: "Or Tal", affil: [1, 2] },
      { name: "Yossi Adi", affil: [2] }
    ],
    affiliations: ["Meta FAIR", "The Hebrew University of Jerusalem"],
    links: [
      { id: "paper", label: "Paper", href: "https://arxiv.org/pdf/2612.27220" },
      { id: "code", label: "Code", href: "https://github.com/facebookresearch/DeFormer" },
      { id: "weights", label: "Weights", href: "https://huggingface.co/facebook/DeFormer" },
      { id: "cite", label: "Cite", action: "cite" },
      { id: "examples", label: "Listen", href: "#/examples" }
    ],
    footer: "DeFormer project page · research preview",
    legal: [
      { label: "Privacy Policy", href: "https://opensource.fb.com/legal/privacy/" },
      { label: "Terms of Use", href: "https://opensource.fb.com/legal/terms/" },
      { label: "Cookie Policy", href: "https://opensource.fb.com/legal/cookie-policy/", ifAnalytics: true }
    ],
    /* Google Analytics 4 measurement ID; empty disables analytics. It loads only on the listed hosts.
     * gtmId records the Google Tag Manager container that index.html loads (it shows the Cookie Policy link). */
    analytics: { gaId: "", gtmId: "GTM-MD66FL9X", hosts: ["github.io"] },
    bibtex: "@misc{deformer2026,\n  title         = {DeFormer: Latent-Based Music Source Separation Beyond Four Stems},\n  author        = {Tal, Or and Adi, Yossi},\n  year          = {2026},\n  eprint        = {2612.27220},\n  archivePrefix = {arXiv},\n  url           = {https://arxiv.org/abs/2612.27220}\n}"
  },

  home: {
    abstract: [
      "In music source separation, we aim to decompose a stereo music recording into a set of individual audio tracks, each isolating a specific instrument or group of instruments. Currently, most systems separate a given mixture considering a four-stem convention: drums, bass, vocals and a residual other that absorbs every other instrument. In this work, we introduce DeFormer, a music source separation model capable of separating a given mixture to 12 instrument group tracks (stems).",
      "Expanding the task from 4 to 12 demands greater sensitivity to instrument-specific cues due to finer distinctions in the target distribution, e.g., sparsity, spectral (or timbral) entanglement, etc. DeFormer addresses these challenges by combining an architecture that extends cross-source interaction during separation with a training recipe adapted to sparse and skewed supervision.",
      "On our held-out set, DeFormer reaches 6.59 dB mean cSDR over 12 targets, 1.06 dB ahead of the closest of four baselines we retrain at the same target count. DeFormer also demonstrates a notable gap in subjective performance on both general audio quality and adjacent source bleeding, measured in a conducted human study involving domain-expert annotators with professional music production backgrounds."
    ],
    explainer: {
      src: "media/overview.mp4",
      poster: "media/overview-poster.jpg",
      button: "Overview video (1:20)"
    }
  },

  method: {
    accordion: {
      lede: "Why twelve stems is a different problem, how DeFormer separates inside a shared latent, and how it is trained. Expand a section to explore it.",
      motivation: "The data beyond four stems, and the separability hypothesis we test",
      model: "Separate once at the bottleneck, with joint attention across stem streams",
      training: "Anchor sampling and a four-term objective for sparse, skewed stems"
    },
    lede: "DeFormer builds on top of SCNet's sparse band-split encoder and decoder, and changes two things: it separates once at the latent bottleneck, and it lets every stem stream attend to every other one.",
    features: [
      { title: "Separate in the latent, not at the output.", text: "At the deepest encoder scale, a linear map in De-Mix expands the latent into one stream per stem, and the streams interact through a stack of joint-attention blocks. Adding a target costs one stream, not one decoder." },
      { title: "Streams talk through joint attention.", text: "Each stream keeps its own norms, projections and feed-forward weights, but all streams are concatenated into one sequence for a shared attention, first along time and then along frequency." },
      { title: "One shared decoder.", text: "The K streams are folded onto the batch axis, so a single stem-agnostic decoder renders every stem. A lightweight per-stem affine output layer tailors the reconstruction." },
      { title: "Attention fusion on the skips.", text: "At every decoder stage, the previous decoder output and the encoder skip are fed into a Fusion module that runs joint attention over time alone, with frequency folded into the batch. Skips are shared by every stem, so this is where each stream draws the details relevant to it." },
      { title: "FIS-RoPE keeps streams distinct and in sync.", text: "A rotary embedding with two positions per token: a flat index along the concatenated sequence, and a per-stream index that resets at each boundary, so the same timestamp gets the same angle in every stream." },
      { title: "An objective for sparse, skewed stems.", text: "Reconstruction losses on the stems present in the mixture, plus remix-consistency, absent-slot leakage and latent-additivity terms (see Training below)." }
    ],
    motivation: {
      lede: "Going beyond four stems is not the same problem with more output heads: the data itself changes. We built a 12-stem corpus, found three properties of stem data that become binding at once, and test what makes a stem hard to separate in two ways: sitar as a natural case (a distinct timbre with only 14 h of data), and a controlled experiment that gives every stem the same ~14 h.",
      outcome: "Outcome: sitar reaches 3.17 dB cSDR with 14 h of data, close to strings (3.99 dB, 126 h), while pitched percussion (52 h) and SFX (85 h) stay near 0 dB. In a controlled 14 h/stem experiment, equalizing the data lowers most stems but leaves the ranking unchanged: data shifts how well a stem separates, not which stems are easy."
    },
    training: {
      title: "Training",
      text: "Each example is built around an anchor stem type drawn uniformly over the twelve, so rare stems anchor as often as common ones. A window is drawn inside the anchor's activated (non-silent) regions, and every other stem of that song active in the window is summed into the mixture. Occasionally, active segments from other songs fill slots the song leaves empty.",
      objectiveTitle: "Training objective",
      objectiveLede: "P is the set of stem slots present in the mixture and A its complement; ω is the mixture, ω<sub>s<sub>i</sub></sub> a reference stem and <span class='hat'>ω</span><sub>s<sub>i</sub></sub> its estimate. α weights are per-term (and, for reconstruction, per-stem) scales; rarer stems are weighted up.",
      losses: [
        { name: "Reconstruction", tag: "present stems",
          eq: "𝓛<sub>recon</sub> = ℓ<sub>1</sub>(𝒳(P)) + ℓ<sub>mel</sub>(𝒳(P′)) + ℓ<sub>cstft</sub>(𝒳(P′))",
          parts: [
            "ℓ<sub>1</sub>(𝒳(P)) = <span class='op'>∑</span><sub>i∈P</sub> <span class='fr'><span>α<span class='ss'><sup>i</sup><sub>ℓ1</sub></span></span><span>|P|</span></span> ‖ <span class='hat'>ω</span><sub>s<sub>i</sub></sub> − ω<sub>s<sub>i</sub></sub> ‖<sub>1</sub>",
            "ℓ<sub>mel</sub>(𝒳(P)) = <span class='op'>∑</span><sub>i∈P</sub> <span class='fr'><span>α<span class='ss'><sup>i</sup><sub>mel</sub></span></span><span>|P|</span></span> ‖ 𝒫(<span class='hat'>ω</span><sub>s<sub>i</sub></sub>) − 𝒫(ω<sub>s<sub>i</sub></sub>) ‖<sub>1</sub>",
            "ℓ<sub>cstft</sub>(𝒳(P)) = <span class='fr'><span>1</span><span>|P|</span></span> <span class='op'>∑</span><sub>i∈P</sub> <span class='fr'><span>α<span class='ss'><sup>i</sup><sub>cstft</sub></span></span><span>|𝒩|</span></span> <span class='op'>∑</span><sub>n∈𝒩</sub> RMS( 𝒮<sub>n</sub>(<span class='hat'>ω</span><sub>s<sub>i</sub></sub>) − 𝒮<sub>n</sub>(ω<sub>s<sub>i</sub></sub>) )"
          ],
          text: "Waveform L1, a mel power-spectrogram distance 𝒫, and a multi-resolution complex-STFT distance (𝒮<sub>n</sub> is the complex STFT at resolution n, so phase is supervised too). The spectral terms are computed on a sampled subset P′ ⊆ P of the present slots." },
        { name: "Remix consistency", tag: "discourages silence",
          eq: "𝓛<sub>remix</sub> = ℓ(<span class='hat'>ω</span>, ω),&nbsp;&nbsp; <span class='hat'>ω</span> = <span class='op'>∑</span><sub>i∈P</sub> <span class='hat'>ω</span><sub>s<sub>i</sub></sub>",
          text: "The present estimates must sum back to the mixture (ℓ = ℓ<sub>1</sub> + ℓ<sub>mel</sub> + ℓ<sub>cstft</sub>). A rare slot that has collapsed to silence leaves its energy missing from the remix, so predicting silence no longer pays." },
        { name: "Absent-slot leakage", tag: "discourages bleeding",
          eq: "𝓛<sub>absent</sub> = <span class='fr'><span>α<sub>absent</sub></span><span>|A|</span></span> <span class='op'>∑</span><sub>j∈A</sub> <span class='fr'><span>‖ 𝒫(<span class='hat'>ω</span><sub>s<sub>j</sub></sub>) ‖<sub>1</sub></span><span>‖ 𝒫(ω) ‖<sub>1</sub></span></span>",
          text: "An absent slot has no reference, only energy it should not emit: a mel-domain leakage ratio that equals one when the slot emits the whole mixture and vanishes when it is silent." },
        { name: "Latent additivity", tag: "approximately additive latents",
          eq: "𝓛<sub>add</sub> = ℓ(<span class='hat'>ω</span><sub>Σ</sub>, ω),&nbsp;&nbsp; <span class='hat'>ω</span><sub>Σ</sub> = <span class='fr'><span>1</span><span>|P|</span></span> <span class='op'>∑</span><sub>i∈P</sub> Dec<sub>i</sub>( <span class='op'>∑</span><sub>j∈P</sub> z<sub>s<sub>j</sub></sub> )",
          text: "Decoding the sum of the present-slot latents should return the mixture, keeping the latent space approximately additive for downstream recombination." }
      ],
      overall: "𝓛 = 𝓛<sub>recon</sub> + 𝓛<sub>remix</sub> + 𝓛<sub>absent</sub> + 𝟙 · 𝓛<sub>add</sub>",
      overallText: "The terms are combined by a gradient balancer: each term's gradient on the stacked estimates is normalized, so its weight sets its share of the update rather than multiplying a loss value. An optional refinement stage then adds adversarial and feature-matching losses from a multi-scale STFT discriminator."
    }
  },

  results: {
    lede: "Four leading architectures retrained for twelve stems on the same corpus and training budget, scored with chunk-level cSDR (museval: one-second windows, median). The internal held-out set is artist-disjoint from training; MoisesDB is fully out of distribution and was never used for design or model selection.",
    kpis: [
      { value: "6.59", unit: "dB", label: "mean cSDR over 12 stems", note: "held-out set · 6.98 dB after refinement" },
      { value: "+1.06", unit: "dB", label: "over the best retrained baseline", note: "Closest baseline, 5.53 dB" },
      { value: "+0.58", unit: "dB", label: "over the closest baseline on MoisesDB", note: "" },
      { value: "4.10", unit: "/ 5", label: "audio quality, blind study", note: "80 music professionals · closest baseline 3.57" }
    ],
    main: {
      title: "Twelve-stem separation",
      caption: "Mean cSDR (dB) over the 12 stems on the internal held-out set. All baselines retrained for 12 stems on the same corpus and schedule.",
      bars: [
        { name: "DeFormer + adv FT", value: 6.98, ours: true, light: true },
        { name: "DeFormer", value: 6.59, ours: true },
        { name: "BS-RoFormer", value: 5.53 },
        { name: "SCNet L", value: 5.26 },
        { name: "Banquet", value: 4.55 },
        { name: "HTDemucs", value: 2.36 }
      ],
      deltaFrom: "DeFormer"
    },
    table1: {
      title: "Per-stem cSDR",
      caption: "Table 1 of the paper. Each score is a median over the evaluation items; All is the mean over the stems the set can score (11 on MoisesDB, which has no sitar) with its song-clustered 95% interval; no-VDB excludes bass, drums and vocals. Bold is best per column.",
      columns: ["Method", "Params", "All", "95% CI", "no-VDB", "Bass", "Drum", "Vocl", "Keys", "SFX", "EGtr", "Pian", "AGtr", "Strg", "Wind", "PPrc", "Sitr"],
      stemColumns: { "Bass": "bass", "Drum": "drums", "Vocl": "vocals", "Keys": "keys", "SFX": "sfx", "EGtr": "e_guitar", "Pian": "piano", "AGtr": "ac_guitar", "Strg": "strings", "Wind": "wind", "PPrc": "pitched_perc", "Sitr": "sitar" },
      noBold: ["Params", "95% CI"],
      groups: [
        { label: "Internal held-out set", rows: [
          { cells: ["Banquet", "25M", 4.55, "4.17–4.99", 2.44, 12.72, 12.20, 7.69, 2.93, 0.24, 3.72, 3.21, 4.65, 2.35, 3.46, 0.29, 1.15] },
          { cells: ["HTDemucs", "42M", 2.36, "2.10–2.61", 0.48, 9.66, 9.50, 4.87, 1.16, 0.00, 0.33, 0.36, 1.82, 0.09, 0.57, 0.00, 0.00] },
          { cells: ["SCNet L", "53M", 5.26, "4.81–5.76", 2.90, 14.40, 13.85, 8.83, 3.62, 0.19, 4.66, 3.62, 5.91, 2.61, 4.09, 0.03, 1.33] },
          { cells: ["BS-RoFormer", "329M", 5.53, "5.11–6.02", 3.38, 13.37, 13.15, 9.34, 3.57, 0.37, 4.98, 4.27, 5.89, 3.47, 5.27, 0.23, 2.40] },
          { cells: ["DeFormer", "156M", 6.59, "6.01–7.25", 4.12, 16.12, 15.47, 10.37, 4.76, 0.42, 6.14, 5.56, 7.37, 3.99, 5.59, 0.10, 3.17], ours: true },
          { cells: ["DeFormer + adv FT", "156M", 6.98, "6.35–7.69", 4.61, 16.39, 15.50, 10.39, 4.65, 0.44, 7.96, 5.96, 7.71, 4.30, 6.38, 0.26, 3.80], ours: true }
        ]},
        { label: "MoisesDB (out of distribution)", rows: [
          { cells: ["Banquet", "25M", 2.95, "2.68–3.39", 0.60, 11.17, 9.84, 6.64, 0.28, 0.00, 1.28, 0.90, 1.35, 0.37, 0.64, 0.00, null] },
          { cells: ["HTDemucs", "42M", 2.10, "1.98–2.26", 0.19, 8.88, 7.91, 4.76, 0.30, 0.00, 0.43, 0.17, 0.57, 0.02, 0.02, 0.01, null] },
          { cells: ["SCNet L", "53M", 3.62, "3.19–4.26", 1.03, 12.20, 11.35, 8.07, 0.66, 0.13, 1.83, 1.39, 2.14, 0.95, 1.09, 0.02, null] },
          { cells: ["BS-RoFormer", "329M", 3.82, "3.34–4.86", 1.52, 11.35, 10.47, 8.04, 1.39, 0.12, 2.75, 1.95, 2.28, 1.00, 2.64, 0.01, null] },
          { cells: ["DeFormer", "156M", 4.40, "3.83–5.52", 1.74, 13.41, 11.92, 9.15, 0.99, 0.33, 2.89, 2.42, 3.38, 1.37, 2.46, 0.08, null], ours: true },
          { cells: ["DeFormer + adv FT", "156M", 4.61, "4.02–5.79", 1.97, 13.69, 12.13, 9.19, 0.90, 0.20, 3.47, 2.39, 3.91, 1.44, 3.29, 0.14, null], ours: true }
        ]}
      ]
    },
    ablation: {
      title: "Where the gain comes from",
      caption: "With the objective held fixed, Fusion adds 0.34 dB and De-Mix a further 0.96 dB over the 348M-parameter scaled SCNet, at under half the parameters. Scale and the objective alone barely move the mean.",
      table: {
        caption: "Table 2 of the paper (internal mean cSDR) with the MoisesDB column of Table 9. The additivity loss leaves the mean unchanged; it is kept for the latent recombination it enables.",
        columns: ["Configuration", "Params", "Internal", "MoisesDB"],
        noBold: ["Params"],
        groups: [
          { label: "", rows: [
            { cells: ["SCNet L (paper loss)", "53M", 5.12, 3.58] },
            { cells: ["  + our losses", "53M", 5.26, 3.74] },
            { cells: ["SCNet XL (own loss)", "348M", 5.20, 3.62] },
            { cells: ["  + our losses", "348M", 5.33, 3.56] },
            { cells: ["    + Fusion", "332M", 5.67, 3.85] },
            { cells: ["      + De-Mix", "156M", 6.63, 4.54], ours: true, note: "(< ½ the params)" },
            { cells: ["      + add. loss (DeFormer)", "156M", 6.59, 4.40], ours: true },
            { cells: ["      + adv. FT", "156M", 6.98, 4.61], ours: true },
            { cells: ["Banquet", "25M", 4.55, null] },
            { cells: ["  + scaled up", "147M", 4.56, null] }
          ]}
        ]
      }
    },
    entanglement: {
      title: "Entanglement matters more than data",
      caption: "DeFormer cSDR (dB) against activated training hours. Sitar, the rarest stem, has 9x less data than strings but a distinct timbre and reaches 3.17 dB. Pitched percussion and SFX have more data but broad, overlapping profiles and collapse to near 0 dB: bells are routed to keys, risers to drums.",
      rows: [
        { stem: "strings", value: 3.99, hours: 126 },
        { stem: "sitar", value: 3.17, hours: 14, highlight: true },
        { stem: "pitched_perc", value: 0.10, hours: 52 },
        { stem: "sfx", value: 0.42, hours: 85 }
      ]
    },
    controlled: {
      title: "Controlled test: 14 hours per stem",
      caption: "The same 46M DeFormer variant trained on ~14 audible hours per stem (the most sitar allows) and on the full corpus, internal held-out set, cSDR (dB) with 95% song-level bootstrap intervals; the higher bar of each pair is drawn solid. Equalizing the data costs 1.1 dB on average, most on drums, bass, keys and piano, but bass, drums and vocals lead under both regimes. Pitched percussion, sitar and SFX change by under 0.7 dB.",
      note: "Smaller models with their own training recipe (App. P of the paper): compare these two runs with each other only, not with the twelve-stem table above.",
      claim: "Data shifts how well a stem separates, not which stems are easy",
      series: [{ id: "a", label: "14 h / stem", color: "#3a78b5" }, { id: "b", label: "Full data", color: "#e07b2e" }],
      labels: { all: "All", no_vdb: "No-VDB" },
      max: 16,
      rows: [
        { key: "all", a: 4.81, aCI: [4.30, 5.36], b: 5.94, bCI: [5.52, 6.39] },
        { key: "no_vdb", a: 3.06, aCI: [2.46, 3.69], b: 3.87, bCI: [3.43, 4.36] },
        { key: "drums", a: 10.29, aCI: [9.41, 11.25], b: 13.47, bCI: [12.21, 14.45] },
        { key: "bass", a: 11.39, aCI: [10.41, 12.71], b: 13.84, bCI: [12.90, 15.04] },
        { key: "vocals", a: 8.52, aCI: [6.57, 10.19], b: 9.15, bCI: [6.99, 10.84] },
        { key: "piano", a: 2.98, aCI: [2.16, 4.01], b: 4.66, bCI: [3.97, 5.49] },
        { key: "ac_guitar", a: 4.87, aCI: [3.51, 6.03], b: 6.45, bCI: [5.33, 7.54] },
        { key: "e_guitar", a: 5.16, aCI: [3.71, 6.82], b: 5.81, bCI: [4.73, 7.18] },
        { key: "wind", a: 4.92, aCI: [2.83, 7.61], b: 5.65, bCI: [4.09, 7.76] },
        { key: "pitched_perc", a: 1.62, aCI: [0.18, 3.79], b: 1.31, bCI: [0.40, 2.65] },
        { key: "keys", a: 1.28, aCI: [0.63, 2.06], b: 4.00, bCI: [3.10, 4.83] },
        { key: "sitar", a: 2.91, aCI: [0.39, 5.36], b: 2.27, bCI: [0.26, 4.19] },
        { key: "sfx", a: 1.21, aCI: [0.12, 2.26], b: 0.90, bCI: [0.20, 1.70] },
        { key: "strings", a: 2.55, aCI: [1.22, 3.98], b: 3.73, bCI: [2.45, 5.15] }
      ]
    },
    listening: {
      title: "Blind listening study",
      caption: "80 raters with professional music-production backgrounds scored 600 segments (50 per stem, 5 ratings each) for audio quality and bleeding on a 1 to 5 scale, higher is better. DeFormer is rated on its pre-refinement checkpoint. Mean ± standard deviation.",
      criteria: [
        { name: "Audio quality", ours: 4.10, oursSd: 0.76, baseline: 3.57, baselineSd: 0.98 },
        { name: "Bleeding (higher = less)", ours: 4.08, oursSd: 0.75, baseline: 3.64, baselineSd: 0.97 }
      ],
      baselineName: "BS-RoFormer (closest baseline)"
    },
    fourStem: {
      title: "Four stems: a sanity check",
      caption: "Table 3 of the paper, cSDR (dB). The 12-stem model is folded to four stems (its nine non-VDB outputs summed into other). Best and second best are marked within each training setting; most intervals overlap. † Scores as reported in the original papers.",
      columns: ["Model", "Bass", "Drum", "Vocl", "Othr", "All", "Bass ", "Drum ", "Vocl ", "Othr ", "All "],
      header: [["", 1], ["MUSDB18-HQ test", 5], ["MoisesDB (4 stems)", 5]],
      noBold: ["Model"],
      rankLabel: "Other training data:",
      groups: [
        { label: "Public checkpoints (training data varies)", rankSet: "other-data", rows: [
          { cells: ["HTDemucs", 9.82, 10.03, 8.90, 6.45, 8.80, 13.08, 11.23, 8.71, 7.21, 10.06] },
          { cells: ["SCNet L", 10.88, 11.45, 10.73, 8.21, 10.31, 13.68, 12.32, 9.88, 9.05, 11.23] },
          { cells: ["BS-RoFormer", 9.66, 11.68, 10.78, 8.10, 10.06, 12.87, 12.53, 10.22, 8.24, 10.97] }
        ]},
        { label: "DeFormer, trained on our internal corpus", rankSet: "other-data", rows: [
          { cells: ["DeFormer (K = 4)", 10.51, 11.77, 10.09, 8.25, 10.16, 13.90, 12.58, 9.92, 8.33, 11.18], ours: true },
          { cells: ["DeFormer (K = 12, folded)", 10.24, 11.71, 10.13, 7.16, 9.81, 13.48, 12.30, 9.86, 7.88, 10.88], ours: true }
        ]},
        { label: "Trained on MUSDB18-HQ only", separator: true, rankSet: "musdb-only", rankStyle: "yellow", rankLabel: "MUSDB18-HQ only:", rows: [
          { cells: ["HTDemucs †", 8.48, 7.94, 7.93, 5.72, 7.52, null, null, null, null, null] },
          { cells: ["SCNet L †", 9.49, 10.98, 10.86, 7.44, 9.69, null, null, null, null, null] },
          { cells: ["BS-RoFormer †", 11.31, 9.49, 10.66, 7.73, 9.80, null, null, null, null, null] },
          { cells: ["DeFormer (K = 4)", 11.24, 10.46, 10.49, 8.05, 10.06, 13.54, 11.47, 10.05, 8.87, 10.98], ours: true }
        ]}
      ]
    }
  },

  examples: {
    lede: "45 examples drawn at random from our artist-disjoint held-out set, each separated into all 12 stems by DeFormer and four baselines. The baselines are retrained for 12 stems with the same training configuration as DeFormer. Click any cell to listen: switching keeps the playhead, so you can A/B systems on the same moment.",
    note: "Audio is mp3 320 kbps. One gain per example (mixture peak to -0.01 dBFS, capped at +24 dB), applied to the mixture, references and estimates alike. Examples are sorted by mean cSDR across all stems and systems. DeFormer here is the pre-refinement checkpoint."
  },

  stems: {
    drums:        { label: "Drums",              short: "Drums",  color: "#cb613c" },
    bass:         { label: "Bass",               short: "Bass",   color: "#c29046" },
    vocals:       { label: "Vocals",             short: "Vocals", color: "#c1a846" },
    piano:        { label: "Piano",              short: "Piano",  color: "#79c047" },
    ac_guitar:    { label: "Acoustic guitar",    short: "Ac. gtr", color: "#45c165" },
    e_guitar:     { label: "Electric guitar",    short: "El. gtr", color: "#47c1a8" },
    wind:         { label: "Wind",               short: "Wind",   color: "#3e8179" },
    pitched_perc: { label: "Pitched percussion", short: "P. perc", color: "#468dc0" },
    keys:         { label: "Keys",               short: "Keys",   color: "#476bc1" },
    sitar:        { label: "Sitar",              short: "Sitar",  color: "#7a45c0" },
    sfx:          { label: "SFX",                short: "SFX",    color: "#c2468e" },
    strings:      { label: "Strings",            short: "Strings", color: "#c0465b" }
  },

  models: {
    ours:       { label: "DeFormer",    ours: true },
    bsroformer: { label: "BS-RoFormer" },
    scnetxl:    { label: "SCNet L" },
    htdemucs:   { label: "HTDemucs" },
    banquet:    { label: "Banquet" }
  }
};
