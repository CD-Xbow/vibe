export default function (doc, oldDoc, user, ctx) {
  if (doc.type === "image") {
    // ImgGen-authored, no authorHandle stamped — open catalog read/write.
    return { channels: ["catalog"], grant: { public: ["catalog"] } };
  }

  if (doc.type === "planet") {
    if (!user) throw { forbidden: "sign in to create planets" };

    if (oldDoc === null) {
      if (doc.authorHandle && doc.authorHandle !== user.userHandle) throw { forbidden: "not author" };
    } else if (oldDoc.authorHandle && doc.authorHandle !== oldDoc.authorHandle) {
      throw { forbidden: "cannot change author" };
    } else if ((oldDoc.authorHandle && oldDoc.authorHandle !== user.userHandle)) {
      throw { forbidden: "not author" };
    }
    return { channels: ["catalog"], grant: { public: ["catalog"], users: { [user.userHandle]: ["catalog"] } } };
  }

  throw { forbidden: "unknown document type" };
}