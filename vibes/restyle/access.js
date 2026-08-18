export default function (doc, oldDoc, user, ctx) {
  if (doc._deleted) {
    if (!user || !oldDoc || (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "only the author can delete this image" };
    }
    return { channels: ["gallery"], grant: { public: ["gallery"] } };
  }

  if (!user) throw { forbidden: "sign in to restyle images" };

  if (doc.type === "image") {
    if (oldDoc === null) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
      throw { forbidden: "cannot change author" };
    } else if (ctx.isImgGenVersionAppend(doc, oldDoc) === false && (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "not author" };
    }
    return { channels: ["gallery"], grant: { public: ["gallery"] } };
  }

  throw { forbidden: "unknown document type" };
}