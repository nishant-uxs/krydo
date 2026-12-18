// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title KrydoMerkleBatch
/// @notice Minimal Merkle-root batch anchor.
///         One root commits to many off-chain credential digests.
///         Inclusion proofs are verified off-chain or via verifyInclusion.
contract KrydoMerkleBatch {
    address public authority;
    mapping(bytes32 => bool) public anchoredRoots;
    mapping(bytes32 => uint256) public rootedAt;
    bytes32[] public roots;

    event RootAnchored(bytes32 indexed root, address indexed poster, uint256 timestamp, uint256 batchSizeHint);

    modifier onlyAuthorityOrPoster() {
        // Poster can be any EOA for measurement; production should gate via issuer registry.
        require(msg.sender != address(0), "zero");
        _;
    }

    constructor(address _authority) {
        authority = _authority;
    }

    function anchorRoot(bytes32 root, uint256 batchSizeHint) external onlyAuthorityOrPoster {
        require(root != bytes32(0), "empty root");
        require(!anchoredRoots[root], "already anchored");
        anchoredRoots[root] = true;
        rootedAt[root] = block.timestamp;
        roots.push(root);
        emit RootAnchored(root, msg.sender, block.timestamp, batchSizeHint);
    }

    /// @notice OpenZeppelin-style Merkle proof check (sorted pairs).
    function verifyInclusion(
        bytes32 leaf,
        bytes32 root,
        bytes32[] calldata proof
    ) external pure returns (bool) {
        bytes32 computed = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            bytes32 p = proof[i];
            if (computed <= p) {
                computed = keccak256(abi.encodePacked(computed, p));
            } else {
                computed = keccak256(abi.encodePacked(p, computed));
            }
        }
        return computed == root;
    }

    function rootCount() external view returns (uint256) {
        return roots.length;
    }
}
