export default function (doc, oldDoc, user, ctx) {
  if (doc.type === "drum-pattern") {
    return { channels: ["patterns"], grant: { public: ["patterns"] }, allowAnonymous: true };
  }

  if (doc.type === "ai-request") {
    return { channels: ["patterns"], grant: { public: ["patterns"] }, allowAnonymous: true };
  }

  throw { forbidden: "unknown document type" };
}