import { describe, expect, it } from 'vitest';
import { parseSqlWhere, parseMongoWhere, coerceTypedWhere } from '../utils/parse-where.js';

describe('parseSqlWhere', () => {
  it('treats % and _ in contains/starts_with as literals', () => {
    const r = parseSqlWhere({ title: { contains: '50%_off!' } }, (f) => f, '?');
    expect(r.params).toEqual(['%50!%!_off!!%']);
    expect(r.sql).toContain("ESCAPE '!'");
  });

  it('matches contains case-insensitively on LIKE dialects', () => {
    const r = parseSqlWhere({ title: { contains: 'HeLLo' } }, (f) => `json_extract(data, '$.${f}')`, '?');
    expect(r.sql).toBe("LOWER(json_extract(data, '$.title')) LIKE ? ESCAPE '!'");
    expect(r.params).toEqual(['%hello%']);
  });

  const getJsonField = (field: string) => `data->>'${field}'`;

  it('translates shorthand operators correctly', () => {
    const res = parseSqlWhere(
      { age: { gt: 18, lt: 65 } },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe("data->>'age' > $1 AND data->>'age' < $2");
    expect(res.params).toEqual([18, 65]);
  });

  it('translates verbose operator aliases (greater_than, less_than, etc.) correctly', () => {
    const res = parseSqlWhere(
      {
        createdAt: { less_than: '2026-08-19T00:00:00Z' },
        score: { greater_than_or_equal: 100 },
        title: { like: 'test' },
      },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe(
      "data->>'createdAt' < $1 AND data->>'score' >= $2 AND (data->>'title')::text ILIKE $3",
    );
    expect(res.params).toEqual(['2026-08-19T00:00:00Z', 100, '%test%']);
  });

  it('normalizes booleans to string parameters for Postgres and MySQL JSON compatibility', () => {
    const res = parseSqlWhere(
      {
        AND: [
          { attending: { equals: true } },
          { checkedIn: { in: [false] } },
          { archived: { not_in: [true, false] } },
          { verified: true },
        ],
      },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe(
      "((data->>'attending' = $1) AND (data->>'checkedIn' IN ($2)) AND (data->>'archived' NOT IN ($3, $4)) AND (data->>'verified' = $5))",
    );
    expect(res.params).toEqual(['true', 'false', 'true', 'false', 'true']);
  });

  it('translates null values to IS NULL and IS NOT NULL without adding parameters', () => {
    const res = parseSqlWhere(
      {
        OR: [
          { tableNumber: null },
          { tableNumber: { equals: null } },
          { tableNumber: { not_equals: null } },
          { tableNumber: { exists: false } },
        ],
      },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe(
      "((data->>'tableNumber' IS NULL) OR (data->>'tableNumber' IS NULL) OR (data->>'tableNumber' IS NOT NULL) OR (data->>'tableNumber' IS NULL))",
    );
    expect(res.params).toEqual([]);
  });

  it('safely handles empty string on promoted columns in Postgres without throwing syntax errors', () => {
    const getPromotedField = (field: string) => `"${field}"`;
    const res = parseSqlWhere(
      {
        AND: [
          { attending: { equals: true } },
          {
            OR: [
              { tableNumber: null },
              { tableNumber: { exists: false } },
              { tableNumber: '' },
            ],
          },
        ],
      },
      getPromotedField,
      'pg',
    );
    expect(res.sql).toBe(
      '(("attending" = $1) AND ((("tableNumber" IS NULL) OR ("tableNumber" IS NULL) OR (("tableNumber")::text = $2))))',
    );
    expect(res.params).toEqual([true, '']);
  });
  it('translates "not" operator and aliases (ne, not_equal, notEquals) correctly', () => {
    const res = parseSqlWhere(
      {
        status: { not: 'archived' },
        deletedAt: { not: null },
        category: { ne: 'news' },
        type: { not_equal: 'promo' },
        flag: { notEquals: 'spam' },
      },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe(
      "data->>'status' != $1 AND data->>'deletedAt' IS NOT NULL AND data->>'category' != $2 AND data->>'type' != $3 AND data->>'flag' != $4",
    );
    expect(res.params).toEqual(['archived', 'news', 'promo', 'spam']);
  });

  it('translates "not" with array (NOT IN) and nested operator (NOT (...)) in parseSqlWhere', () => {
    const res = parseSqlWhere(
      {
        tag: { not: ['draft', 'archived'] },
        score: { not: { gt: 10 } },
      },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe(
      "data->>'tag' NOT IN ($1, $2) AND NOT (data->>'score' > $3)",
    );
    expect(res.params).toEqual(['draft', 'archived', 10]);
  });

  it('translates top-level NOT clause in parseSqlWhere', () => {
    const res = parseSqlWhere(
      {
        NOT: [{ status: { equals: 'archived' } }, { hidden: true }],
      },
      getJsonField,
      'pg',
    );
    expect(res.sql).toBe(
      "(NOT ((data->>'status' = $1) AND (data->>'hidden' = $2)))",
    );
    expect(res.params).toEqual(['archived', 'true']);
  });
});

describe('parseMongoWhere', () => {
  it('escapes regex metacharacters in contains/starts_with', () => {
    expect(parseMongoWhere({ title: { contains: 'a(b' } })).toEqual({
      title: { $regex: 'a\\(b', $options: 'i' },
    });
    expect(parseMongoWhere({ title: { starts_with: '[x]' } })).toEqual({
      title: { $regex: '^\\[x\\]', $options: 'i' },
    });
  });

  it('translates verbose operator aliases correctly', () => {
    const res = parseMongoWhere({
      createdAt: { less_than: '2026-08-19T00:00:00Z' },
      score: { greater_than_or_equal: 100 },
      title: { like: 'test' },
    });
    expect(res).toEqual({
      $and: [
        { createdAt: { $lt: '2026-08-19T00:00:00Z' } },
        { score: { $gte: 100 } },
        { title: { $regex: 'test', $options: 'i' } },
      ],
    });
  });

  it('translates "not" operator and aliases correctly', () => {
    const res = parseMongoWhere({
      status: { not: 'archived' },
      tag: { not: ['draft', 'archived'] },
      title: { not: { contains: 'test' } },
    });
    expect(res).toEqual({
      $and: [
        { status: { $ne: 'archived' } },
        { tag: { $nin: ['draft', 'archived'] } },
        { title: { $not: { $regex: 'test', $options: 'i' } } },
      ],
    });
  });

  it('translates top-level NOT clause correctly in parseMongoWhere', () => {
    const res = parseMongoWhere({
      NOT: [{ status: { equals: 'archived' } }],
    });
    expect(res).toEqual({
      $nor: [{ status: { $eq: 'archived' } }],
    });
  });
});

describe("coerceTypedWhere", () => {
  const fields = [
    { name: "views", type: "number" },
    { name: "price", type: "money" },
    { name: "active", type: "boolean" },
    { name: "title", type: "text" },
  ];

  it("turns numeric strings into numbers for number and money fields", () => {
    expect(
      coerceTypedWhere(
        { views: { greater_than: "10" }, price: "500", OR: [{ views: { in: ["5", "20"] } }] },
        fields,
      ),
    ).toEqual({ views: { greater_than: 10 }, price: 500, OR: [{ views: { in: [5, 20] } }] });
  });

  it("leaves text that is not a plain number, text operators and other fields alone", () => {
    const where = { views: { equals: "ten", contains: "1" }, title: { equals: "10" } };
    expect(coerceTypedWhere(where, fields)).toEqual(where);
  });

  it("still coerces booleans", () => {
    expect(coerceTypedWhere({ active: "true" }, fields)).toEqual({ active: true });
  });
});
