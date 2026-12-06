import type { GroupMemberRole, GroupMemberStatus } from "../enums/group.enums.js";

export interface GroupMemberProps {
  id: string;
  groupId: string;
  userId: string;
  invitedById: string | null;
  role: GroupMemberRole;
  status: GroupMemberStatus;
  enteredAt: Date | null;
  leftAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export class GroupMember {
  readonly id: string;
  readonly groupId: string;
  readonly userId: string;
  readonly invitedById: string | null;
  readonly role: GroupMemberRole;
  readonly status: GroupMemberStatus;
  readonly enteredAt: Date | null;
  readonly leftAt: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: GroupMemberProps) {
    this.id = props.id;
    this.groupId = props.groupId;
    this.userId = props.userId;
    this.invitedById = props.invitedById;
    this.role = props.role;
    this.status = props.status;
    this.enteredAt = props.enteredAt;
    this.leftAt = props.leftAt;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }
}
