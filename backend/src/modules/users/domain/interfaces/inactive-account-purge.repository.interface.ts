export interface InactiveAccountPurgeCandidate {
  id: string;
  email: string;
  name: string;
  inactivatedAt: Date;
}

export interface UserStoredFileKey {
  id: string;
  storageKey: string;
}

export interface IInactiveAccountPurgeRepository {
  findInactiveUsersBatch(params: {
    cutoffDate: Date;
    limit: number;
    excludeUserIds: string[];
  }): Promise<InactiveAccountPurgeCandidate[]>;
  listUserStoredFiles(userId: string): Promise<UserStoredFileKey[]>;
  purgeUserAccount(userId: string): Promise<{ transferredGroupsCount: number }>;
}
