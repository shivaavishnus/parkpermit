import mongoose from 'mongoose';
import { app } from './app.js';
import { env } from './config/env.js';

mongoose
  .connect(env.mongodbUri)
  .then(() => {
    app.listen(env.port, () => {
      console.log(`ParkPermit server listening on :${env.port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to connect to MongoDB', err);
    process.exit(1);
  });
