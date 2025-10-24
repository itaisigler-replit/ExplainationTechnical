// This application doesn't require persistent storage
// All molecule conversions are stateless API calls

export interface IStorage {}

export class MemStorage implements IStorage {
  constructor() {}
}

export const storage = new MemStorage();
