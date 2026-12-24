# ADR 0001: Use MongoDB over PostgreSQL

**Status:** Accepted  
**Date:** 2024-08-14 (retroactive - decision made during initial architecture)  
**Deciders:** Development Team  
**Related:** `server/config/db.js`, all models in `server/models/`

---

## Context

FitForge requires a database to store user data, workout sessions, meal entries, weight tracking, and exercise/food libraries. The primary decision was between:

1. **PostgreSQL** (relational, SQL, strict schema)
2. **MongoDB** (document-based, NoSQL, flexible schema)

### Requirements
- Store user profiles with varying fitness goals (weight loss, muscle gain, maintenance, etc.)
- Track workouts with varying exercise types, sets/reps structures
- Handle meal entries with nested nutrition data
- Support future feature expansion without breaking schema migrations
- Quick prototyping during MVP phase
- Low operational overhead for small team

### Constraints
- Small development team (1-2 developers initially)
- MVP needed within 3 months
- Schema likely to evolve as user feedback comes in
- No dedicated DBA available

---

## Decision

**We chose MongoDB with Mongoose ODM.**

### Reasons

**1. Schema Flexibility**
Fitness data is inherently variable:
- Workout structures differ (bodyweight vs weighted, timed vs reps)
- Nutrition data varies by food source (USDA vs manual entry)
- User goals and tracking preferences evolve

MongoDB allows schema evolution without migrations:
```javascript
// Easy to add new fields without ALTER TABLE
const userSchema = new Schema({
  email: String,
  goals: [String],  // Added later without migration
  preferences: {     // Nested objects work naturally
    theme: String,
    units: String
  }
});
```

**2. Nested Data Structures**
Workout sessions naturally nest exercises, sets, and reps:
```javascript
{
  userId: ObjectId("..."),
  date: "2024-12-24",
  exercises: [
    {
      exerciseId: ObjectId("..."),
      sets: [
        { reps: 10, weight: 135 },
        { reps: 8, weight: 145 }
      ]
    }
  ]
}
```

In PostgreSQL, this requires either:
- Multiple JOIN tables (complex queries)
- JSON columns (loses relational benefits)

**3. Rapid Prototyping**
Mongoose schemas are JavaScript-native, reducing context switching:
- No need for separate migration files
- Schema changes visible in code immediately
- Virtual fields and hooks streamline business logic

**4. Hosting Simplicity**
MongoDB Atlas provides:
- Free tier (512MB) sufficient for MVP
- Automatic backups and monitoring
- No server management required
- Easy scaling when needed

**5. Developer Experience**
Team more familiar with JavaScript/JSON than SQL:
- Shorter learning curve
- Fewer syntax errors
- Better debugging (JSON in/out)

---

## Alternatives Considered

### PostgreSQL
**Pros:**
- ACID compliance (stronger consistency guarantees)
- Better for complex queries with many JOINs
- Mature ecosystem, extensive tooling
- Superior for analytics and reporting

**Cons:**
- Rigid schema (migrations required for every change)
- More complex setup and maintenance
- Nested structures require JOIN tables or JSON columns
- Steeper learning curve for team

**Why rejected:** Schema rigidity would slow down MVP iteration. Analytics can be added later via MongoDB aggregation pipeline or separate reporting DB.

### Firebase Firestore
**Pros:**
- Real-time sync (useful for collaborative features)
- Generous free tier
- Zero backend maintenance

**Cons:**
- Vendor lock-in (hard to migrate away)
- Limited query capabilities (no JOINs, complex filters)
- Pricing scales unpredictably with reads/writes
- Less control over data structure

**Why rejected:** Too limiting for complex fitness analytics. Need full query control for future features.

### SQLite
**Pros:**
- Simplest possible setup (file-based)
- No server required
- Perfect for local development

**Cons:**
- Not suitable for production (single-writer limitation)
- No horizontal scaling
- Requires migration to real DB for production

**Why rejected:** Would require eventual migration to production DB, doubling work.

---

## Consequences

### Positive
- ✅ **Fast MVP development** - No time wasted on migrations during rapid iteration
- ✅ **Easy schema evolution** - Added guest mode, weight tracking, voice features without schema headaches
- ✅ **Natural data modeling** - Nested structures match domain model (workouts → exercises → sets)
- ✅ **Free hosting** - MongoDB Atlas free tier covers MVP phase
- ✅ **Developer velocity** - Team productive from day 1, no SQL learning curve

### Negative
- ⚠️ **Eventual consistency** - Less strict than PostgreSQL ACID (acceptable for fitness tracking)
- ⚠️ **Complex queries harder** - Aggregation pipeline has learning curve (mitigated by keeping queries simple)
- ⚠️ **Data integrity** - No foreign key constraints (must enforce in application code)
- ⚠️ **Storage overhead** - JSON format uses more disk space than normalized SQL (negligible for our scale)

### Mitigation Strategies
1. **Data validation:** Use Mongoose schema validation + server-side checks
2. **Referential integrity:** Manual checks in application code (see `auth` middleware)
3. **Query complexity:** Keep analytics simple, use aggregation pipeline when needed
4. **Future scaling:** Plan for read replicas or sharding if user base grows significantly

---

## Implementation Notes

### Current Usage
- **Mongoose version:** 9.9.2
- **Connection:** `server/config/db.js` with retry logic
- **Indexes:** Applied on frequently queried fields (`user`, `createdAt`, `email`)
- **Validation:** Schema-level + custom validators in models

### Schema Conventions
```javascript
// All models use timestamps
const schema = new Schema({...}, { timestamps: true });

// User references use ObjectId
userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }

// Indexes for performance
schema.index({ user: 1, createdAt: -1 });
```

### Migration Path (if needed in future)
If we outgrow MongoDB (unlikely), migration path would be:
1. Add PostgreSQL alongside MongoDB (read from Mongo, write to both)
2. Backfill historical data via batch jobs
3. Switch reads to PostgreSQL
4. Deprecate MongoDB

Estimated effort: 2-3 months for full migration. Not anticipated within 2-year horizon.

---

## Review Schedule

**Next review:** December 2025 (1 year after initial deployment)  
**Triggers for re-evaluation:**
- User base exceeds 100K active users
- Complex analytics queries become bottleneck
- Need for multi-document ACID transactions
- Team composition changes (adds SQL expert)

---

## References

- [Mongoose Documentation](https://mongoosejs.com/)
- [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)
- [MongoDB Aggregation Pipeline](https://www.mongodb.com/docs/manual/aggregation/)
- Discussion: Initial architecture planning doc (not in repo)
