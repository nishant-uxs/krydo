pragma circom 2.1.6;

// Minimal age/score predicate: prove value >= threshold without revealing value.
// Compile with: circom age_gte.circom --r1cs --wasm --sym -o build
include "../node_modules/circomlib/circuits/comparators.circom";

template AgeGte(nBits) {
    signal input value;      // private
    signal input threshold;  // public
    signal output ok;

    component gte = GreaterEqThan(nBits);
    gte.in[0] <== value;
    gte.in[1] <== threshold;
    ok <== gte.out;
    ok === 1;
}

component main {public [threshold]} = AgeGte(32);
