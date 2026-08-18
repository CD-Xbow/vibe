export default function (doc, oldDoc, user, ctx) {
  if (doc._deleted) {
    if (!user) throw { forbidden: "sign in" };
    if (oldDoc && oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle && !user.isOwner)
      throw { forbidden: "not author" };
    return { channels: ["patterns"], grant: { public: ["patterns"] } };
  }

  if (doc.type === "pattern") {
    if (!user) throw { forbidden: "sign in to save patterns" };
    // Docs may lack authorHandle (older saves and anonymous-era writes);
    // only enforce author integrity when the old doc carries one.
    if (oldDoc && oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle)
      throw { forbidden: "cannot change author" };
    return { channels: ["patterns"], grant: { public: ["patterns"] } };
  }

  throw { forbidden: "unknown document type" };
}
