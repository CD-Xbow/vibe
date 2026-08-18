export default function (doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in" };
  const ch = "user:" + user.userHandle;

  if (doc._deleted) {
    const owner = (oldDoc && oldDoc.authorHandle) ? oldDoc.authorHandle : user.userHandle;
    if (owner !== user.userHandle) throw { forbidden: "not author" };
    return { channels: [ch], grant: { users: { [user.userHandle]: [ch] } } };
  }

  if (doc.type === "image") {
    if (oldDoc === null) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
      throw { forbidden: "cannot change author" };
    } else if (ctx.isImgGenVersionAppend(doc, oldDoc) === false && (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "not author" };
    }
    return { channels: [ch], grant: { users: { [user.userHandle]: [ch] } } };
  }

  throw { forbidden: "unknown document type" };
}