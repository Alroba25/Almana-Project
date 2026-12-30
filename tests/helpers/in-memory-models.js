const mongoose = require('mongoose');

function wrapQuery(resolver) {
  const query = {
    select() {
      return query;
    },
    sort(sortSpec) {
      query._sort = sortSpec;
      return query;
    },
    skip(n) {
      query._skip = n;
      return query;
    },
    limit(n) {
      query._limit = n;
      return query;
    },
    populate(field) {
      query._populate = field;
      return query;
    },
    async exec() {
      return resolver(query);
    },
    then(onFulfilled, onRejected) {
      return query.exec().then(onFulfilled, onRejected);
    },
  };
  return query;
}

function createInMemoryDeps() {
  const admins = new Map();
  const medicines = new Map();
  const scanEvents = [];
  const feedbackEntries = new Map();

  const AdminModel = {
    _records: admins,
    seed(record) {
      const id = record._id || new mongoose.Types.ObjectId();
      const now = new Date();
      const doc = {
        _id: id,
        name: record.name,
        email: record.email.toLowerCase(),
        passwordHash: record.passwordHash,
        isActive: record.isActive ?? true,
        tokenVersion: record.tokenVersion ?? 0,
        lastLoginAt: record.lastLoginAt ?? null,
        createdAt: record.createdAt ?? now,
        updatedAt: record.updatedAt ?? now,
      };
      admins.set(id.toString(), doc);
      return doc;
    },
    findOne(filter) {
      return wrapQuery(async () => {
        for (const doc of admins.values()) {
          if (filter.email && doc.email !== filter.email) continue;
          return doc;
        }
        return null;
      });
    },
    findById(id) {
      return wrapQuery(async () => admins.get(String(id)) || null);
    },
    findOneAndUpdate(filter, update) {
      return wrapQuery(async () => {
        const doc = admins.get(String(filter._id));
        if (!doc) return null;
        if (filter.isActive !== undefined && doc.isActive !== filter.isActive) {
          return null;
        }
        if (
          filter.tokenVersion !== undefined &&
          doc.tokenVersion !== filter.tokenVersion
        ) {
          return null;
        }
        if (update.$set) Object.assign(doc, update.$set);
        if (update.$inc) {
          for (const [key, val] of Object.entries(update.$inc)) {
            doc[key] = (doc[key] || 0) + val;
          }
        }
        doc.updatedAt = new Date();
        return doc;
      });
    },
    updateOne(filter, update) {
      return wrapQuery(async () => {
        const doc = admins.get(String(filter._id));
        if (!doc) return { modifiedCount: 0 };
        if (
          filter.tokenVersion !== undefined &&
          doc.tokenVersion !== filter.tokenVersion
        ) {
          return { modifiedCount: 0 };
        }
        if (update.$set) Object.assign(doc, update.$set);
        if (update.$inc) {
          for (const [key, val] of Object.entries(update.$inc)) {
            doc[key] = (doc[key] || 0) + val;
          }
        }
        doc.updatedAt = new Date();
        return { modifiedCount: 1 };
      });
    },
  };

  function makeMedicineDoc(raw) {
    const doc = {
      ...raw,
      async save() {
        doc.updatedAt = new Date();
        medicines.set(doc._id.toString(), doc);
        return doc;
      },
    };
    return doc;
  }

  function matchesMedicineFilter(doc, filter = {}) {
    if (
      filter._id &&
      typeof filter._id === 'object' &&
      '$ne' in filter._id &&
      String(doc._id) === String(filter._id.$ne)
    ) {
      return false;
    }
    if (filter.isActive !== undefined && doc.isActive !== filter.isActive) {
      return false;
    }
    if (filter['qrCode.token'] && doc.qrCode?.token !== filter['qrCode.token']) {
      return false;
    }
    if (
      filter['image.publicId'] !== undefined &&
      doc.image?.publicId !== filter['image.publicId']
    ) {
      return false;
    }
    if (Array.isArray(filter.$or)) {
      const matched = filter.$or.some((clause) => {
        if (clause.name instanceof RegExp) return clause.name.test(doc.name);
        if (clause.genericName instanceof RegExp) {
          return clause.genericName.test(doc.genericName);
        }
        for (const [k, v] of Object.entries(clause)) {
          const audioMatch = /^audioMeta\.([a-z]+)\.publicId$/.exec(k);
          if (audioMatch) {
            if (doc.audioMeta?.[audioMatch[1]]?.publicId === v) return true;
          }
        }
        return false;
      });
      if (!matched) return false;
    }
    return true;
  }

  const MedicineModel = {
    _records: medicines,
    async create(data) {
      const id = new mongoose.Types.ObjectId();
      const now = new Date();
      const doc = makeMedicineDoc({
        _id: id,
        ...data,
        createdAt: now,
        updatedAt: now,
      });
      medicines.set(id.toString(), doc);
      return doc;
    },
    find(filter = {}) {
      return wrapQuery(async (query) => {
        const items = Array.from(medicines.values()).filter((doc) =>
          matchesMedicineFilter(doc, filter),
        );
        if (query._sort?.createdAt === -1) {
          items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return items;
      });
    },
    findOne(filter = {}) {
      return wrapQuery(async () => {
        for (const doc of medicines.values()) {
          if (matchesMedicineFilter(doc, filter)) return doc;
        }
        return null;
      });
    },
    findById(id) {
      return wrapQuery(async () => medicines.get(String(id)) || null);
    },
    findByIdAndDelete(id) {
      return wrapQuery(async () => {
        const key = String(id);
        const existing = medicines.get(key) || null;
        if (existing) medicines.delete(key);
        return existing;
      });
    },
    countDocuments(filter = {}) {
      return wrapQuery(async () => {
        let count = 0;
        for (const doc of medicines.values()) {
          if (matchesMedicineFilter(doc, filter)) count += 1;
        }
        return count;
      });
    },
  };

  const ScanEventModel = {
    _records: scanEvents,
    async create(data) {
      const now = new Date();
      const doc = {
        _id: new mongoose.Types.ObjectId(),
        medicineId: data.medicineId,
        language: data.language,
        scannedAt: data.scannedAt ?? now,
        createdAt: now,
        updatedAt: now,
      };
      scanEvents.push(doc);
      return doc;
    },
    countDocuments() {
      return wrapQuery(async () => scanEvents.length);
    },
    find() {
      return wrapQuery(async (query) => {
        let list = [...scanEvents];
        if (query._sort?.scannedAt === -1) {
          list.sort((a, b) => b.scannedAt.getTime() - a.scannedAt.getTime());
        }
        if (query._limit) {
          list = list.slice(0, query._limit);
        }
        if (query._populate === 'medicineId') {
          return list.map((item) => {
            const med = medicines.get(String(item.medicineId));
            return {
              ...item,
              medicineId: med
                ? { _id: med._id, name: med.name, genericName: med.genericName }
                : null,
            };
          });
        }
        return list;
      });
    },
    async aggregate(pipeline) {
      const groupStage = pipeline[0]?.$group;
      if (!groupStage) return [];

      if (groupStage._id === '$medicineId') {
        const grouped = new Map();
        for (const ev of scanEvents) {
          const key = String(ev.medicineId);
          const entry = grouped.get(key) || {
            _id: ev.medicineId,
            scanCount: 0,
            lastScannedAt: null,
          };
          entry.scanCount += 1;
          if (!entry.lastScannedAt || ev.scannedAt > entry.lastScannedAt) {
            entry.lastScannedAt = ev.scannedAt;
          }
          grouped.set(key, entry);
        }
        return Array.from(grouped.values());
      }

      if (groupStage._id === '$language') {
        const grouped = new Map();
        for (const ev of scanEvents) {
          grouped.set(ev.language, (grouped.get(ev.language) || 0) + 1);
        }
        return Array.from(grouped.entries()).map(([lang, count]) => ({
          _id: lang,
          count,
        }));
      }

      return [];
    },
  };

  function matchesFeedbackFilter(doc, filter = {}) {
    if (filter.medicineId && String(doc.medicineId) !== String(filter.medicineId)) {
      return false;
    }
    if (filter.rating !== undefined && doc.rating !== filter.rating) {
      return false;
    }
    if (filter.language && doc.language !== filter.language) {
      return false;
    }
    if (filter.status !== undefined) {
      if (typeof filter.status === 'string' && doc.status !== filter.status) {
        return false;
      }
      if (
        typeof filter.status === 'object' &&
        filter.status !== null &&
        '$ne' in filter.status &&
        doc.status === filter.status.$ne
      ) {
        return false;
      }
    }
    return true;
  }

  function makeFeedbackDoc(raw) {
    const doc = {
      ...raw,
      async save() {
        doc.updatedAt = new Date();
        feedbackEntries.set(doc._id.toString(), doc);
        return doc;
      },
    };
    return doc;
  }

  function populateFeedbackMedicine(doc) {
    const med = medicines.get(String(doc.medicineId));
    return {
      ...doc,
      medicineId: med
        ? { _id: med._id, name: med.name, genericName: med.genericName }
        : null,
      async save() {
        doc.status = this.status;
        doc.updatedAt = new Date();
        feedbackEntries.set(doc._id.toString(), doc);
        return this;
      },
    };
  }

  const FeedbackModel = {
    _records: feedbackEntries,
    async create(data) {
      const id = new mongoose.Types.ObjectId();
      const now = new Date();
      const doc = makeFeedbackDoc({
        _id: id,
        medicineId: data.medicineId,
        rating: data.rating,
        comment: data.comment ?? '',
        language: data.language,
        status: data.status ?? 'pending',
        createdAt: data.createdAt ?? now,
        updatedAt: data.updatedAt ?? now,
      });
      feedbackEntries.set(id.toString(), doc);
      return doc;
    },
    findById(id) {
      return wrapQuery(async (query) => {
        const doc = feedbackEntries.get(String(id)) || null;
        if (!doc) return null;
        if (query._populate === 'medicineId') {
          return populateFeedbackMedicine(doc);
        }
        return doc;
      });
    },
    countDocuments(filter = {}) {
      return wrapQuery(async () => {
        let count = 0;
        for (const doc of feedbackEntries.values()) {
          if (matchesFeedbackFilter(doc, filter)) count += 1;
        }
        return count;
      });
    },
    find(filter = {}) {
      return wrapQuery(async (query) => {
        let list = Array.from(feedbackEntries.values()).filter((doc) =>
          matchesFeedbackFilter(doc, filter),
        );
        if (query._sort?.createdAt === -1) {
          list.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        if (query._skip) {
          list = list.slice(query._skip);
        }
        if (query._limit) {
          list = list.slice(0, query._limit);
        }
        if (query._populate === 'medicineId') {
          return list.map(populateFeedbackMedicine);
        }
        return list;
      });
    },
    async aggregate(pipeline) {
      let rows = Array.from(feedbackEntries.values());
      for (const stage of pipeline) {
        if (stage.$match) {
          rows = rows.filter((doc) => matchesFeedbackFilter(doc, stage.$match));
        }
        if (stage.$group) {
          const field = stage.$group._id;
          if (field === '$rating') {
            const counts = new Map();
            for (const doc of rows) {
              counts.set(doc.rating, (counts.get(doc.rating) || 0) + 1);
            }
            return Array.from(counts.entries()).map(([rating, count]) => ({
              _id: rating,
              count,
            }));
          }
          if (field === '$status') {
            const counts = new Map();
            for (const doc of rows) {
              counts.set(doc.status, (counts.get(doc.status) || 0) + 1);
            }
            return Array.from(counts.entries()).map(([status, count]) => ({
              _id: status,
              count,
            }));
          }
        }
      }
      return [];
    },
  };

  return { AdminModel, MedicineModel, ScanEventModel, FeedbackModel };
}

module.exports = { createInMemoryDeps };
