export default function (doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in required to access the bridge terminal" };

  const validTypes = ["log", "engineering", "medical", "navigation"];
  if (!validTypes.includes(doc.type)) throw { forbidden: "unknown document type" };

  // Author fixed at create; ownership immutable. On update a non-author may
  // only append one legitimate ImgGen version — the platform predicate
  // ctx.isImgGenVersionAppend decides that (oldDoc is null on create).
  if (oldDoc === null) {
    doc.authorHandle = user.userHandle;
  } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
    throw { forbidden: "cannot change author" };
  } else if (ctx.isImgGenVersionAppend(doc, oldDoc) === false && (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
    throw { forbidden: "not author" };
  }

  // Shared bridge terminal: all crew (any signed-in user) can read all entries.
  return { channels: ["bridge"], grant: { public: ["bridge"] } };
}