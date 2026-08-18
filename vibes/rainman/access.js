export default function (doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in to save predictions" };

  if (typeof doc._id === "string" && doc._id.startsWith("app-settings-")) {
    const ch = `settings:${user.userHandle}`;
    if (doc._id !== `app-settings-${user.userHandle}`) throw { forbidden: "not your settings" };
    return { channels: [ch], grant: { users: { [user.userHandle]: [ch] } } };
  }

  if (doc.type === "prediction") {
    if (oldDoc === null) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
      throw { forbidden: "cannot change author" };
    } else if (ctx.isImgGenVersionAppend(doc, oldDoc) === false && (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "not author" };
    }
    return { channels: ["predictions"], grant: { public: ["predictions"] } };
  }

  throw { forbidden: "unknown document type" };
}