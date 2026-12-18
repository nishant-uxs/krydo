/**
 * Measured journal contracts (multisig / private / merkle).
 * Production continues on `shared/contracts.ts` → deployment.json.
 * Server may set KRYDO_USE_MEASURED_CONTRACTS=1 to prefer these.
 */
import measured from "../contracts/measured.json";
import multiArt from "../contracts/artifacts/KrydoAuthorityMultisig.json";
import privArt from "../contracts/artifacts/KrydoCredentialsPrivate.json";
import merkleArt from "../contracts/artifacts/KrydoMerkleBatch.json";
import type { InterfaceAbi } from "ethers";

export const MEASURED = measured;

export const MULTISIG_ADDRESS = measured.contracts.KrydoAuthorityMultisig;
export const PRIVATE_CREDENTIALS_ADDRESS = measured.contracts.KrydoCredentialsPrivate;
export const MERKLE_BATCH_ADDRESS = measured.contracts.KrydoMerkleBatch;

export const MULTISIG_ABI = multiArt.abi as InterfaceAbi;
export const PRIVATE_CREDENTIALS_ABI = privArt.abi as InterfaceAbi;
export const MERKLE_BATCH_ABI = merkleArt.abi as InterfaceAbi;

export function useMeasuredContracts(): boolean {
  return process.env.KRYDO_USE_MEASURED_CONTRACTS === "1";
}
