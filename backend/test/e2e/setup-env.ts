// App tests use the in-memory queue, not the developer's Redis.
process.env.REDIS_URL = '';
