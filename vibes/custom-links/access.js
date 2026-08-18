export default function (doc, oldDoc, user, ctx) {
  if (doc.type === "link") {
    if (!user) throw { forbidden: "sign in to add links" };
    if (oldDoc === null) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
      throw { forbidden: "cannot change author" };
    } else if (ctx.isImgGenVersionAppend(doc, oldDoc) === false && (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "not author" };
    }
    return { channels: ["links"], grant: { public: ["links"] } };
  }

  throw { forbidden: "unknown document type" };
}