export default function (doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in" };

  const ch = "user:" + user.userHandle;

  if (oldDoc === null) {
    if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
  } else {
    if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) throw { forbidden: "cannot change author" };
    if ((oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) throw { forbidden: "not author" };
  }

  return { channels: [ch], grant: { users: { [user.userHandle]: [ch] } } };
}