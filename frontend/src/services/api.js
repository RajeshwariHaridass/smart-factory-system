import axios from 'axios';

const API_BASE_URL = 'http://localhost:8000';

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const apiService = {
  /**
   * Fetch current Digital Twin factory state
   */
  getState: async () => {
    const response = await client.get('/api/state');
    return response.data;
  },

  /**
   * Run a single tick manually
   */
  step: async () => {
    const response = await client.post('/api/step');
    return response.data;
  },

  /**
   * Reset factory to initial state
   */
  reset: async () => {
    const response = await client.post('/api/reset');
    return response.data;
  },

  /**
   * Start auto-run background loop on backend
   */
  startAutoRun: async () => {
    const response = await client.post('/api/auto/start');
    return response.data;
  },

  /**
   * Stop auto-run background loop
   */
  stopAutoRun: async () => {
    const response = await client.post('/api/auto/stop');
    return response.data;
  },

  /**
   * Change speed delay of the simulation ticks
   */
  setSpeed: async (speedMs) => {
    const response = await client.post(`/api/auto/speed?speed_ms=${speedMs}`);
    return response.data;
  },
};
