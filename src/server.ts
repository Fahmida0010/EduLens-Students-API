// server.ts (রুট ফোল্ডারে)
import app from './app';
import { checkDatabaseConnection } from './db';

const PORT = process.env.PORT || 3000;

async function startServer() {
  await checkDatabaseConnection();
  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
}

startServer();