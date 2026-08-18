export default function (doc, oldDoc, user, ctx) {
  if (doc.type === "trip") {
    // Anyone (signed in or anonymous) can log a new trip calculation.
    if (oldDoc === null) {
      return { channels: ["public"], grant: { public: ["public"] }, allowAnonymous: true };
    }
    // Trips are write-once content — no edits after creation.
    throw { forbidden: "trip records cannot be edited" };
  }

  throw { forbidden: "unknown document type" };
}