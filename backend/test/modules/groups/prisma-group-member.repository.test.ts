import assert from "node:assert/strict";
import test from "node:test";
import type { PrismaClient } from "../../../generated/prisma/client.js";
import {
  ContributionKind,
  GroupMemberRole,
  GroupMemberStatus,
} from "../../../src/modules/groups/domain/enums/group.enums.js";
import {
  PrismaGroupMemberRepository,
  computeSignedContributionTotal,
} from "../../../src/modules/groups/infrastructure/repositories/prisma-group-member.repository.js";

const groupId = "11111111-1111-4111-8111-111111111111";
const userAId = "22222222-2222-4222-8222-222222222222";
const userBId = "33333333-3333-4333-8333-333333333333";

function makeMemberRow(id: string, userId: string, name: string, role: GroupMemberRole) {
  const now = new Date("2026-12-16T12:00:00.000Z");
  return {
    id,
    groupId,
    userId,
    invitedById: null,
    role,
    status: GroupMemberStatus.ACCEPTED,
    enteredAt: now,
    leftAt: null,
    createdAt: now,
    updatedAt: now,
    user: { id: userId, name, username: name.toLowerCase() },
  };
}

test("computeSignedContributionTotal soma CONTRIBUTION, subtrai REVERSAL e aplica piso 0", () => {
  assert.equal(
    computeSignedContributionTotal([
      { kind: ContributionKind.CONTRIBUTION, _sum: { amount: "250.55" } },
      { kind: ContributionKind.REVERSAL, _sum: { amount: "100.20" } },
    ]),
    150.35,
  );

  // Piso zero quando estornos superam contribuições
  assert.equal(
    computeSignedContributionTotal([
      { kind: ContributionKind.CONTRIBUTION, _sum: { amount: "100.00" } },
      { kind: ContributionKind.REVERSAL, _sum: { amount: "150.00" } },
    ]),
    0,
  );

  // Evita -0
  assert.equal(
    Object.is(
      computeSignedContributionTotal([
        { kind: ContributionKind.CONTRIBUTION, _sum: { amount: "0.001" } },
        { kind: ContributionKind.REVERSAL, _sum: { amount: "0.002" } },
      ]),
      -0,
    ),
    false,
  );
});

test("PrismaGroupMemberRepository subtrai REVERSAL de totalContributed em listByGroup, upsertInvite e updateStatus", async () => {
  const groupByCalls: Array<{ by: readonly string[]; where: unknown }> = [];

  const mockPrisma = {
    groupMember: {
      upsert: async () => makeMemberRow("mem-1", userAId, "Ana", GroupMemberRole.MEMBER),
      update: async () => makeMemberRow("mem-1", userAId, "Ana", GroupMemberRole.MEMBER),
      findMany: async () => [
        makeMemberRow("mem-1", userAId, "Ana", GroupMemberRole.OWNER),
        makeMemberRow("mem-2", userBId, "Bruno", GroupMemberRole.MEMBER),
      ],
    },
    groupContribution: {
      groupBy: async (args: { by: readonly string[]; where: unknown }) => {
        groupByCalls.push(args);
        if (args.by.includes("userId")) {
          return [
            { userId: userAId, kind: ContributionKind.CONTRIBUTION, _sum: { amount: "500.00" } },
            { userId: userAId, kind: ContributionKind.REVERSAL, _sum: { amount: "125.40" } },
            { userId: userBId, kind: ContributionKind.CONTRIBUTION, _sum: { amount: "80.00" } },
            { userId: userBId, kind: ContributionKind.REVERSAL, _sum: { amount: "120.00" } },
          ];
        }
        return [
          { kind: ContributionKind.CONTRIBUTION, _sum: { amount: "300.00" } },
          { kind: ContributionKind.REVERSAL, _sum: { amount: "75.25" } },
        ];
      },
    },
  } as unknown as PrismaClient;

  const repository = new PrismaGroupMemberRepository(mockPrisma);

  const members = await repository.listByGroup(groupId);
  assert.equal(members.length, 2);
  assert.equal(members[0]?.totalContributed, 374.6);
  assert.equal(members[1]?.totalContributed, 0);

  const invited = await repository.upsertInvite({
    id: "mem-1",
    groupId,
    userId: userAId,
    invitedById: userBId,
    role: GroupMemberRole.MEMBER,
    status: GroupMemberStatus.PENDING,
  });
  assert.equal(invited.totalContributed, 224.75);

  const updated = await repository.updateStatus({
    id: "mem-1",
    status: GroupMemberStatus.ACCEPTED,
    enteredAt: new Date("2026-12-16T12:00:00.000Z"),
  });
  assert.equal(updated.totalContributed, 224.75);

  assert.deepEqual(groupByCalls[0]?.by, ["userId", "kind"]);
  assert.deepEqual(groupByCalls[1]?.by, ["kind"]);
  assert.deepEqual(groupByCalls[2]?.by, ["kind"]);
});
