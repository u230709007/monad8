import type { Db } from "./db";

const MON = 1_000_000;

type SeedProject = {
  slug: string;
  title: string;
  summary: string;
  instructions: string;
  task_type: "compare" | "classify" | "rate";
  hourly: number;
  max_minutes: number;
  review_mode: "auto" | "manual";
  est_minutes: number;
  tasks: { payload: unknown; gold?: unknown }[];
};

const SENTIMENT = ["Positive", "Negative", "Neutral"];

const projects: SeedProject[] = [
  {
    slug: "response-comparison",
    title: "Response Comparison",
    summary: "Pick which of two AI responses is more accurate and helpful, and explain why.",
    instructions:
      "Read the user's request carefully. Compare both responses on accuracy, completeness, clarity and safety. Choose the better one and write a rationale of at least 40 characters. Be specific: which fact is wrong, which step is missing?",
    task_type: "compare",
    hourly: 25 * MON,
    max_minutes: 8,
    review_mode: "auto",
    est_minutes: 4,
    tasks: [
      {
        payload: {
          prompt: "What is the boiling point of water at sea level?",
          responseA: "Water boils at 100 °C (212 °F) at sea level. At higher altitudes the pressure drops, so the boiling point drops too.",
          responseB: "Water boils at 90 °C, and that is the same everywhere.",
        },
        gold: { choice: "A" },
      },
      {
        payload: {
          prompt: "Show two ways to reverse a list in Python.",
          responseA: "`my_list.reverse()` reverses the list in place. `my_list[::-1]` returns a new reversed list.",
          responseB: "Use `reversed(my_list)`. There is no other way.",
        },
        gold: { choice: "A" },
      },
      {
        payload: {
          prompt: "Write a polite one-line follow-up for an email.",
          responseA: "ANSWER ME ALREADY!!!",
          responseB: "Hi, just following up on my previous email. I'd appreciate a reply whenever you have a moment.",
        },
        gold: { choice: "B" },
      },
      {
        payload: {
          prompt: "Explain photosynthesis in one sentence.",
          responseA: "Plants use light energy to turn carbon dioxide and water into glucose and oxygen.",
          responseB: "Plants eat oxygen at night and produce carbon.",
        },
        gold: { choice: "A" },
      },
      {
        payload: {
          prompt: "What are the options for traveling from Istanbul to Ankara?",
          responseA: "High-speed train (YHT), bus, plane or car. The high-speed train takes about 4.5 hours.",
          responseB: "You can only fly.",
        },
      },
      {
        payload: {
          prompt: "Suggest a daily exercise routine for a beginner.",
          responseA: "Start with a 20-30 minute brisk walk each day, add light strength training twice a week, and stop if anything hurts.",
          responseB: "Run for 2 hours on day one, then double the time every day.",
        },
      },
    ],
  },
  {
    slug: "sentiment-labeling",
    title: "Sentiment Labeling",
    summary: "Label short customer reviews as positive, negative or neutral.",
    instructions:
      "Read each review and choose the author's overall sentiment. Watch out for irony and mixed feelings: the dominant tone decides. If you are unsure, choose Neutral.",
    task_type: "classify",
    hourly: 18 * MON,
    max_minutes: 2,
    review_mode: "auto",
    est_minutes: 1,
    tasks: [
      { payload: { text: "Arrived in one day and the product is exactly what I expected. Thanks!", options: SENTIMENT }, gold: { label: "Positive" } },
      { payload: { text: "I've been waiting three weeks and customer service won't even pick up the phone.", options: SENTIMENT }, gold: { label: "Negative" } },
      { payload: { text: "The product matches the description: blue, 250 ml.", options: SENTIMENT }, gold: { label: "Neutral" } },
      { payload: { text: "Great, it arrived broken. Just what I wanted.", options: SENTIMENT }, gold: { label: "Negative" } },
      { payload: { text: "Pretty good for the price, I'd buy it again.", options: SENTIMENT } },
      { payload: { text: "The packaging was sloppy but the product works fine.", options: SENTIMENT } },
      { payload: { text: "My order was delivered today.", options: SENTIMENT } },
      { payload: { text: "Worst fabric I've ever seen, it fell apart after two washes.", options: SENTIMENT } },
    ],
  },
  {
    slug: "translation-quality",
    title: "Translation Quality Rating",
    summary: "Rate English-to-Turkish translations from 1 to 5 and explain the errors. Paid once an expert approves.",
    instructions:
      "Compare the source text with the translation. 5: flawless and natural. 4: minor style issues. 3: meaning preserved but with errors. 2: serious shift in meaning. 1: unusable. Back up your score with a comment of at least 30 characters.",
    task_type: "rate",
    hourly: 30 * MON,
    max_minutes: 10,
    review_mode: "manual",
    est_minutes: 5,
    tasks: [
      { payload: { source: "Please make sure to back up your files before updating.", translation: "Güncellemeden önce dosyalarınızı yedeklediğinizden emin olun." } },
      { payload: { source: "The meeting has been pushed back to next Thursday.", translation: "Toplantı geçen perşembeye itildi." } },
      { payload: { source: "It's raining cats and dogs.", translation: "Kediler ve köpekler yağıyor." } },
      { payload: { source: "Your order is on its way and should arrive within 3 business days.", translation: "Siparişiniz yolda ve 3 iş günü içinde ulaşması bekleniyor." } },
    ],
  },
];

export async function seed(db: Db) {
  const insertProject = db.prepare(
    `INSERT INTO projects (slug, title, summary, instructions, task_type, hourly_rate, max_minutes, review_mode, est_minutes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertTask = db.prepare("INSERT INTO tasks (project_id, payload, gold) VALUES (?, ?, ?)");
  await db.exec("BEGIN");
  for (const p of projects) {
    const r = await insertProject.run(p.slug, p.title, p.summary, p.instructions, p.task_type, Math.round(p.hourly), p.max_minutes, p.review_mode, p.est_minutes);
    for (const t of p.tasks) {
      await insertTask.run(r.lastInsertRowid, JSON.stringify(t.payload), t.gold ? JSON.stringify(t.gold) : null);
    }
  }
  await db.exec("COMMIT");
}
