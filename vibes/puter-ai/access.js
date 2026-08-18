export default function (doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in required" };

  if (doc.type === "message") {
    if (oldDoc === null) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
      throw { forbidden: "cannot change author" };
    } else if (ctx.isImgGenVersionAppend(doc, oldDoc) === false && (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "not author" };
    }
    return { channels: ["messages"], grant: { public: ["messages"] } };
  }

  if (doc.type === "model-setting") {
    ctx.requireRole("owner");
    return { channels: ["model-settings"], grant: { public: ["model-settings"] } };
  }

  throw { forbidden: "unknown document type" };
}