import type { AccountMeta, Address, Instruction, InstructionWithAccounts, InstructionWithData } from '@solana/kit';
import { AccountRole, createClient, generateKeyPairSigner, isSignerRole, type ReadonlyUint8Array } from '@solana/kit';
import { litesvm } from '@solana/kit-plugin-litesvm';
import { generatedSigner } from '@solana/kit-plugin-signer';
import { describe, expect, it } from 'vitest';

import {
    getAuthorizeCheckedInstruction,
    getAuthorizeCheckedWithSeedInstruction,
    getAuthorizeInstruction,
    getAuthorizeWithSeedInstruction,
    getDeactivateInstruction,
    getDelegateStakeInstruction,
    getInitializeCheckedInstruction,
    getMergeInstruction,
    getWithdrawInstruction,
    parseAuthorizeCheckedInstruction,
    parseAuthorizeCheckedWithSeedInstruction,
    parseAuthorizeInstruction,
    parseAuthorizeWithSeedInstruction,
    parseDeactivateInstruction,
    parseDelegateStakeInstruction,
    parseInitializeCheckedInstruction,
    parseMergeInstruction,
    parseStakeInstruction,
    parseWithdrawInstruction,
    StakeAuthorize,
    stakeProgram,
} from '../src';

const CLOCK = 'SysvarC1ock11111111111111111111111111111111' as Address;
const RENT = 'SysvarRent111111111111111111111111111111111' as Address;
const STAKE_HISTORY = 'SysvarStakeHistory1111111111111111111111111' as Address;
const STAKE_CONFIG = 'StakeConfig11111111111111111111111111111111' as Address;

type ParsableInstruction = Instruction &
    InstructionWithAccounts<readonly AccountMeta[]> &
    InstructionWithData<ReadonlyUint8Array>;

/** Adds the older list's accounts to an instruction built with the current list. */
function toOlderAccounts(instruction: ParsableInstruction, index: number, extra: Address[]): ParsableInstruction {
    const metas = extra.map(address => ({ address, role: AccountRole.READONLY }));
    const { accounts } = instruction;
    return { ...instruction, accounts: [...accounts.slice(0, index), ...metas, ...accounts.slice(index)] };
}

const [stakeSigner, authority, newAuthority, lockupAuthority, otherSigner] = await Promise.all(
    Array.from({ length: 5 }, generateKeyPairSigner),
);
const stake = stakeSigner.address;
const other = otherSigner.address;
const client = await createClient().use(generatedSigner()).use(litesvm()).use(stakeProgram());
const seedArgs = { authorityOwner: other, authoritySeed: 'seed', stakeAuthorize: StakeAuthorize.Withdrawer };

// Each case: a current instruction, its parser, and the accounts the older list adds at `index`.
const cases: {
    extra: Address[];
    index: number;
    instruction: ParsableInstruction;
    name: string;
    parse: (instruction: ParsableInstruction) => { accounts: object };
    /** The position, in the older list, of an authority account the program doesn't check. */
    unchecked?: number;
}[] = [
    {
        extra: [CLOCK],
        index: 1,
        instruction: getAuthorizeInstruction({ arg0: other, arg1: StakeAuthorize.Staker, authority, stake }),
        name: 'Authorize',
        unchecked: 2,
        parse: parseAuthorizeInstruction,
    },
    {
        extra: [CLOCK],
        index: 1,
        instruction: getAuthorizeInstruction({
            arg0: other,
            arg1: StakeAuthorize.Withdrawer,
            authority,
            lockupAuthority,
            stake,
        }),
        name: 'Authorize with a lockup authority',
        unchecked: 2,
        parse: parseAuthorizeInstruction,
    },
    {
        extra: [CLOCK],
        index: 1,
        instruction: getAuthorizeCheckedInstruction({
            authority,
            newAuthority,
            stake,
            stakeAuthorize: StakeAuthorize.Staker,
        }),
        name: 'AuthorizeChecked',
        unchecked: 2,
        parse: parseAuthorizeCheckedInstruction,
    },
    {
        extra: [CLOCK],
        index: 1,
        instruction: getAuthorizeCheckedInstruction({
            authority,
            lockupAuthority,
            newAuthority,
            stake,
            stakeAuthorize: StakeAuthorize.Withdrawer,
        }),
        name: 'AuthorizeChecked with a lockup authority',
        unchecked: 2,
        parse: parseAuthorizeCheckedInstruction,
    },
    {
        extra: [CLOCK],
        index: 2,
        instruction: getAuthorizeWithSeedInstruction({
            ...seedArgs,
            base: authority,
            newAuthorizedPubkey: other,
            stake,
        }),
        name: 'AuthorizeWithSeed',
        parse: parseAuthorizeWithSeedInstruction,
    },
    {
        extra: [CLOCK],
        index: 2,
        instruction: getAuthorizeWithSeedInstruction({
            ...seedArgs,
            base: authority,
            lockupAuthority,
            newAuthorizedPubkey: other,
            stake,
        }),
        name: 'AuthorizeWithSeed with a lockup authority',
        parse: parseAuthorizeWithSeedInstruction,
    },
    {
        extra: [CLOCK],
        index: 2,
        instruction: getAuthorizeCheckedWithSeedInstruction({ ...seedArgs, base: authority, newAuthority, stake }),
        name: 'AuthorizeCheckedWithSeed',
        parse: parseAuthorizeCheckedWithSeedInstruction,
    },
    {
        extra: [CLOCK],
        index: 2,
        instruction: getAuthorizeCheckedWithSeedInstruction({
            ...seedArgs,
            base: authority,
            lockupAuthority,
            newAuthority,
            stake,
        }),
        name: 'AuthorizeCheckedWithSeed with a lockup authority',
        parse: parseAuthorizeCheckedWithSeedInstruction,
    },
    {
        extra: [CLOCK],
        index: 1,
        instruction: getDeactivateInstruction({ stake, stakeAuthority: authority }),
        name: 'Deactivate',
        unchecked: 2,
        parse: parseDeactivateInstruction,
    },
    {
        extra: [CLOCK, STAKE_HISTORY, STAKE_CONFIG],
        index: 2,
        instruction: getDelegateStakeInstruction({ stake, stakeAuthority: authority, vote: other }),
        name: 'DelegateStake',
        unchecked: 5,
        parse: parseDelegateStakeInstruction,
    },
    {
        extra: [RENT],
        index: 1,
        instruction: getInitializeCheckedInstruction({ stake, stakeAuthority: other, withdrawAuthority: authority }),
        name: 'InitializeChecked',
        parse: parseInitializeCheckedInstruction,
    },
    {
        extra: [CLOCK, STAKE_HISTORY],
        index: 2,
        instruction: getMergeInstruction({ destinationStake: stake, sourceStake: other, stakeAuthority: authority }),
        name: 'Merge',
        unchecked: 4,
        parse: parseMergeInstruction,
    },
    {
        extra: [CLOCK, STAKE_HISTORY],
        index: 2,
        instruction: getWithdrawInstruction({ args: 5n, recipient: other, stake, withdrawAuthority: authority }),
        name: 'Withdraw',
        parse: parseWithdrawInstruction,
    },
    {
        extra: [CLOCK, STAKE_HISTORY],
        index: 2,
        instruction: getWithdrawInstruction({
            args: 5n,
            lockupAuthority,
            recipient: other,
            stake,
            withdrawAuthority: authority,
        }),
        name: 'Withdraw with a lockup authority',
        parse: parseWithdrawInstruction,
    },
];

describe.each(cases)('parsing $name', ({ extra, index, instruction, parse }) => {
    const older = toOlderAccounts(instruction, index, extra);

    it('returns every account of the current list in order', () => {
        const accounts = Object.values(parse(instruction).accounts).filter(Boolean);
        expect(accounts).toEqual(instruction.accounts);
    });

    it('returns the same result for the older list', () => {
        expect(parse(older)).toEqual(parse(instruction));
    });

    it('returns the same result for the older list through `parseStakeInstruction`', () => {
        expect(parseStakeInstruction(older)).toEqual(parseStakeInstruction(instruction));
        expect(parseStakeInstruction(older)).toMatchObject(parse(instruction));
    });

    it('returns the same result for the older list through the plugin', () => {
        expect(client.stake.parseInstruction(older)).toEqual(parseStakeInstruction(instruction));
    });
});

describe.each(cases.filter(({ unchecked }) => unchecked !== undefined))(
    'parsing an older $name whose authority did not sign',
    ({ extra, index, instruction, parse, unchecked }) => {
        const older = toOlderAccounts(instruction, index, extra);
        const unsigned = {
            ...older,
            accounts: older.accounts.map((meta, i) =>
                i === unchecked ? { ...meta, role: AccountRole.READONLY } : meta,
            ),
        };

        it('uses a signer as the authority in the passing cases', () => {
            expect(older.accounts[unchecked!]?.address).toBe(authority.address);
            expect(isSignerRole(older.accounts[unchecked!]!.role)).toBe(true);
        });

        it('throws', () => {
            expect(() => parse(unsigned)).toThrow('is not a signer');
        });

        it('throws through `parseStakeInstruction` and the plugin', () => {
            expect(() => parseStakeInstruction(unsigned)).toThrow('is not a signer');
            expect(() => client.stake.parseInstruction(unsigned)).toThrow('is not a signer');
        });
    },
);

describe.each(cases.filter(({ unchecked }) => unchecked === undefined))(
    'parsing an older $name whose accounts did not sign',
    ({ extra, index, instruction, parse }) => {
        it('does not throw, since the program checks these accounts itself', () => {
            const older = toOlderAccounts(instruction, index, extra);
            const unsigned = {
                ...older,
                accounts: older.accounts.map(meta => ({ ...meta, role: AccountRole.READONLY })),
            };
            expect(() => parse(unsigned)).not.toThrow();
        });
    },
);

it('only checks the authority position, not the lockup authority', () => {
    const instruction = getAuthorizeInstruction({
        arg0: other,
        arg1: StakeAuthorize.Withdrawer,
        authority,
        lockupAuthority,
        stake,
    });
    const older = toOlderAccounts(instruction, 1, [CLOCK]);
    const unsignedLockup = {
        ...older,
        accounts: older.accounts.map((meta, i) => (i === 3 ? { ...meta, role: AccountRole.READONLY } : meta)),
    };
    expect(parseAuthorizeInstruction(unsignedLockup).accounts.lockupAuthority?.address).toBe(lockupAuthority.address);
});

it('accepts an unsigned authority in the current list, as the generated parsers do', () => {
    const instruction = getDeactivateInstruction({ stake, stakeAuthority: authority });
    const unsigned = {
        ...instruction,
        accounts: [instruction.accounts[0], { address: authority.address, role: AccountRole.READONLY }],
    };
    expect(parseDeactivateInstruction(unsigned).accounts.stakeAuthority.address).toBe(authority.address);
});

it('rejects an older instruction whose authority is missing', () => {
    const older = toOlderAccounts(getDeactivateInstruction({ stake, stakeAuthority: authority }), 1, [CLOCK]);
    expect(() => parseDeactivateInstruction({ ...older, accounts: older.accounts.slice(0, 2) })).toThrow();
});

it('keeps the current list when the Clock sysvar comes after the authority', () => {
    const instruction = getDeactivateInstruction({ stake, stakeAuthority: authority });
    const withTrailingClock = toOlderAccounts(instruction, 2, [CLOCK]);
    expect(parseDeactivateInstruction(withTrailingClock)).toEqual(parseDeactivateInstruction(instruction));
});

it('only treats the Rent sysvar as an older InitializeChecked account', () => {
    const instruction = getInitializeCheckedInstruction({ stake, stakeAuthority: CLOCK, withdrawAuthority: authority });
    expect(parseInitializeCheckedInstruction(instruction).accounts.stakeAuthority.address).toBe(CLOCK);
});
