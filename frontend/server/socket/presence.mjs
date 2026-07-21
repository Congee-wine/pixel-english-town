const presenceKey = 'plaza:presence';
const presenceTtlMs = 45_000;

const upsertScript = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
local users, count = {}, 0
for _, member in ipairs(redis.call('ZRANGE', KEYS[1], 0, -1)) do
  local separator = string.find(member, '|', 1, true)
  if separator then
    local userId = string.sub(member, separator + 1)
    if not users[userId] then users[userId] = true; count = count + 1 end
  end
end
return count`;

const removeScript = `
redis.call('ZREM', KEYS[1], ARGV[1])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[2])
local users, count = {}, 0
for _, member in ipairs(redis.call('ZRANGE', KEYS[1], 0, -1)) do
  local separator = string.find(member, '|', 1, true)
  if separator then
    local userId = string.sub(member, separator + 1)
    if not users[userId] then users[userId] = true; count = count + 1 end
  end
end
return count`;

export function createPresenceStore(redis) {
  return {
    refreshMs: 30_000,
    async upsert(member) {
      const now = Date.now();
      return Number(await redis.eval(upsertScript, 1, presenceKey, now, now + presenceTtlMs, member));
    },
    async remove(member) {
      return Number(await redis.eval(removeScript, 1, presenceKey, member, Date.now()));
    },
  };
}
