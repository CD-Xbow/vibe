function personalLogDb(doc, oldDoc, user, ctx) {
  if (!user) throw { forbidden: "sign in to keep your log" };
  const mine = "user:" + user.userHandle;

  if (doc.type === "note") {
    if (!oldDoc) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else {
      if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) throw { forbidden: "cannot change author" };
      if ((oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) throw { forbidden: "not author" };
    }
    return { channels: [mine], grant: { users: { [user.userHandle]: [mine] } } };
  }

  throw { forbidden: "unknown document type" };
}

export { personalLogDb as "personal-log-db" };