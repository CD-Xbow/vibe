export default function (doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in required" };
  const ch = "user:" + user.userHandle;

  if (doc._deleted) {
    if (!oldDoc || (oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) throw { forbidden: "not your filter" };
    return { channels: [ch], grant: { users: { [user.userHandle]: [ch] } } };
  }

  if (!oldDoc) {
    if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
  } else {
    if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) throw { forbidden: "cannot change author" };
    if ((oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) throw { forbidden: "not author" };
  }
  return { channels: [ch], grant: { users: { [user.userHandle]: [ch] } } };
}