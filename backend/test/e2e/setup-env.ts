// App tests use memory, not the developer's Redis or database.
process.env.REDIS_URL = '';
process.env.DATABASE_URL = '';
// Never send real email from a test.
process.env.SMTP_HOST = '';
