import { extendClient, isSignerRole } from '@solana/kit';
import type { Address, Instruction, InstructionWithData, ReadonlyUint8Array } from '@solana/kit';

import {
    identifyStakeInstruction,
    parseAuthorizeCheckedInstruction as parseAuthorizeCheckedInstructionBase,
    parseAuthorizeCheckedWithSeedInstruction as parseAuthorizeCheckedWithSeedInstructionBase,
    parseAuthorizeInstruction as parseAuthorizeInstructionBase,
    parseAuthorizeWithSeedInstruction as parseAuthorizeWithSeedInstructionBase,
    parseDeactivateInstruction as parseDeactivateInstructionBase,
    parseDelegateStakeInstruction as parseDelegateStakeInstructionBase,
    parseInitializeCheckedInstruction as parseInitializeCheckedInstructionBase,
    parseMergeInstruction as parseMergeInstructionBase,
    parseStakeInstruction as parseStakeInstructionBase,
    parseWithdrawInstruction as parseWithdrawInstructionBase,
    type ParsedStakeInstruction,
    StakeInstruction,
    stakeProgram as stakeProgramBase,
} from './generated';

// The program accepts two account lists for these instructions: the current one, described by the
// IDL, and an older one that also has sysvars. They are told apart as in `program/src/processor.rs`:
// the older list has the Clock or Rent sysvar at a known position. The generated parsers only know
// the current list, so the functions below remove the older list's extra accounts first.
//
// For five instructions the program skips the authority account of the older list: it reads the
// signatures of all accounts instead. A parser that returned that account could name an account
// that never signed, so these parsers throw when it isn't a signer.

const CLOCK = 'SysvarC1ock11111111111111111111111111111111' as Address;
const RENT = 'SysvarRent111111111111111111111111111111111' as Address;

/**
 * The accounts that only the older list has: `count` accounts from `index`, the first one being `sysvar`.
 * `authority` is the position, in the older list, of an authority account the program doesn't check.
 */
type ExtraAccounts = Readonly<{ authority?: number; count: number; index: number; sysvar: Address }>;

const EXTRA_ACCOUNTS: { readonly [T in StakeInstruction]?: ExtraAccounts } = {
    [StakeInstruction.Authorize]: { authority: 2, count: 1, index: 1, sysvar: CLOCK },
    [StakeInstruction.AuthorizeChecked]: { authority: 2, count: 1, index: 1, sysvar: CLOCK },
    [StakeInstruction.AuthorizeCheckedWithSeed]: { count: 1, index: 2, sysvar: CLOCK },
    [StakeInstruction.AuthorizeWithSeed]: { count: 1, index: 2, sysvar: CLOCK },
    [StakeInstruction.Deactivate]: { authority: 2, count: 1, index: 1, sysvar: CLOCK },
    // Clock, stake history and stake config.
    [StakeInstruction.DelegateStake]: { authority: 5, count: 3, index: 2, sysvar: CLOCK },
    [StakeInstruction.InitializeChecked]: { count: 1, index: 1, sysvar: RENT },
    // Clock and stake history.
    [StakeInstruction.Merge]: { authority: 4, count: 2, index: 2, sysvar: CLOCK },
    // Clock and stake history.
    [StakeInstruction.Withdraw]: { count: 2, index: 2, sysvar: CLOCK },
};

function removeExtraAccounts<T extends Instruction>(instruction: T, extra: ExtraAccounts | undefined): T {
    const { accounts } = instruction;
    if (!accounts || !extra || accounts[extra.index]?.address !== extra.sysvar) return instruction;
    const authority = extra.authority === undefined ? undefined : accounts[extra.authority];
    if (authority && !isSignerRole(authority.role)) {
        throw new Error(
            `Account ${extra.authority} (${authority.address}) of this older stake instruction is not a signer. ` +
                'The program does not check it, so it cannot be shown as the authority.',
        );
    }
    return Object.freeze({
        ...instruction,
        accounts: Object.freeze([...accounts.slice(0, extra.index), ...accounts.slice(extra.index + extra.count)]),
    });
}

/** Makes a generated parser accept the older account list too. */
function acceptOlderAccounts<TParser extends (instruction: never) => unknown>(
    type: StakeInstruction,
    parser: TParser,
): TParser {
    return ((instruction: Instruction) =>
        parser(removeExtraAccounts(instruction, EXTRA_ACCOUNTS[type]) as never)) as unknown as TParser;
}

export const parseAuthorizeInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.Authorize,
    parseAuthorizeInstructionBase,
);
export const parseAuthorizeCheckedInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.AuthorizeChecked,
    parseAuthorizeCheckedInstructionBase,
);
export const parseAuthorizeCheckedWithSeedInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.AuthorizeCheckedWithSeed,
    parseAuthorizeCheckedWithSeedInstructionBase,
);
export const parseAuthorizeWithSeedInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.AuthorizeWithSeed,
    parseAuthorizeWithSeedInstructionBase,
);
export const parseDeactivateInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.Deactivate,
    parseDeactivateInstructionBase,
);
export const parseDelegateStakeInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.DelegateStake,
    parseDelegateStakeInstructionBase,
);
export const parseInitializeCheckedInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.InitializeChecked,
    parseInitializeCheckedInstructionBase,
);
export const parseMergeInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.Merge,
    parseMergeInstructionBase,
);
export const parseWithdrawInstruction = /* @__PURE__ */ acceptOlderAccounts(
    StakeInstruction.Withdraw,
    parseWithdrawInstructionBase,
);

export function parseStakeInstruction<TProgram extends string>(
    instruction: Instruction<TProgram> & InstructionWithData<ReadonlyUint8Array>,
): ParsedStakeInstruction<TProgram> {
    return parseStakeInstructionBase(
        removeExtraAccounts(instruction, EXTRA_ACCOUNTS[identifyStakeInstruction(instruction)]),
    );
}

/** The generated plugin, with `parseInstruction` accepting the older account lists too. */
export const stakeProgram: typeof stakeProgramBase = config => client => {
    const { stake } = stakeProgramBase(config)(client);
    return extendClient(client, { stake: { ...stake, parseInstruction: parseStakeInstruction } });
};
