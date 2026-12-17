import type { AccountMeta, Address, Instruction, InstructionWithAccounts, InstructionWithData } from '@solana/kit';
import { AccountRole, createClient, generateKeyPairSigner, type ReadonlyUint8Array } from '@solana/kit';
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
}[] = [
    {
        extra: [CLOCK],
        index: 1,
        instruction: getAuthorizeInstruction({ arg0: other, arg1: StakeAuthorize.Staker, authority, stake }),
        name: 'Authorize',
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
        parse: parseDeactivateInstruction,
    },
    {
        extra: [CLOCK, STAKE_HISTORY, STAKE_CONFIG],
        index: 2,
        instruction: getDelegateStakeInstruction({ stake, stakeAuthority: authority, vote: other }),
        name: 'DelegateStake',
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

it('returns the authority of an older list as is, even when it did not sign', () => {
    const older = toOlderAccounts(getDeactivateInstruction({ stake, stakeAuthority: authority }), 1, [CLOCK]);
    const unsigned = {
        ...older,
        accounts: older.accounts.map((meta, i) =>
            i === 2 ? { address: meta.address, role: AccountRole.READONLY } : meta,
        ),
    };
    expect(parseDeactivateInstruction(unsigned).accounts.stakeAuthority).toEqual({
        address: authority.address,
        role: AccountRole.READONLY,
    });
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
