export enum GroupStatus {
  ACTIVE = "ACTIVE",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}

export enum GroupMemberRole {
  OWNER = "OWNER",
  MEMBER = "MEMBER",
}

export enum GroupMemberStatus {
  PENDING = "PENDING",
  ACCEPTED = "ACCEPTED",
  DECLINED = "DECLINED",
  LEFT = "LEFT",
  REMOVED = "REMOVED",
}

export enum ContributionKind {
  CONTRIBUTION = "CONTRIBUTION",
  REVERSAL = "REVERSAL",
}
