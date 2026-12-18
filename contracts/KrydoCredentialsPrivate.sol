// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IKrydoAuthorityPriv {
    function isIssuer(address _addr) external view returns (bool);
    function rootAuthority() external view returns (address);
}

/// @title KrydoCredentialsPrivate
/// @notice Privacy-preserving anchor: stores salted hashes of claim metadata
///         instead of plaintext claimType/claimSummary.
///         Holder may be a fresh per-credential address (pseudonym).
contract KrydoCredentialsPrivate {
    IKrydoAuthorityPriv public authority;

    enum CredentialStatus { None, Active, Revoked }

    struct Credential {
        address issuer;
        address holder;           // may be a one-time pseudonym
        bytes32 claimTypeHash;    // keccak256(salt || claimType)
        bytes32 claimSummaryHash; // keccak256(salt || claimSummary)
        bytes32 saltHash;         // keccak256(salt) — salt itself stays off-chain
        CredentialStatus status;
        uint256 issuedAt;
        uint256 revokedAt;
    }

    mapping(bytes32 => Credential) public credentials;
    bytes32[] public credentialHashes;

    mapping(address => bytes32[]) public holderCredentials;
    mapping(address => bytes32[]) public issuerCredentials;

    event CredentialIssued(
        bytes32 indexed hash,
        address indexed issuer,
        address indexed holder,
        bytes32 claimTypeHash,
        uint256 timestamp
    );
    event CredentialRevoked(bytes32 indexed hash, address indexed revoker, uint256 timestamp);

    modifier onlyIssuer() {
        require(authority.isIssuer(msg.sender), "Not an approved issuer");
        _;
    }

    constructor(address _authority) {
        authority = IKrydoAuthorityPriv(_authority);
    }

    function issueCredential(
        bytes32 _hash,
        address _holder,
        bytes32 _claimTypeHash,
        bytes32 _claimSummaryHash,
        bytes32 _saltHash
    ) external onlyIssuer {
        require(credentials[_hash].status == CredentialStatus.None, "Credential hash already exists");
        require(_holder != address(0), "Invalid holder address");
        require(_saltHash != bytes32(0), "Empty salt hash");

        credentials[_hash] = Credential({
            issuer: msg.sender,
            holder: _holder,
            claimTypeHash: _claimTypeHash,
            claimSummaryHash: _claimSummaryHash,
            saltHash: _saltHash,
            status: CredentialStatus.Active,
            issuedAt: block.timestamp,
            revokedAt: 0
        });

        credentialHashes.push(_hash);
        holderCredentials[_holder].push(_hash);
        issuerCredentials[msg.sender].push(_hash);

        emit CredentialIssued(_hash, msg.sender, _holder, _claimTypeHash, block.timestamp);
    }

    function revokeCredential(bytes32 _hash) external {
        Credential storage cred = credentials[_hash];
        require(cred.status == CredentialStatus.Active, "Credential not active");
        require(
            cred.issuer == msg.sender || authority.rootAuthority() == msg.sender,
            "Only issuer or root can revoke"
        );

        cred.status = CredentialStatus.Revoked;
        cred.revokedAt = block.timestamp;

        emit CredentialRevoked(_hash, msg.sender, block.timestamp);
    }

    function verifyCredential(bytes32 _hash)
        external
        view
        returns (
            bool valid,
            address issuer,
            address holder,
            bytes32 claimTypeHash,
            bytes32 claimSummaryHash,
            uint256 issuedAt,
            bool issuerActive
        )
    {
        Credential memory cred = credentials[_hash];
        bool isActive = cred.status == CredentialStatus.Active;
        bool issuerStillActive = authority.isIssuer(cred.issuer);
        return (
            isActive,
            cred.issuer,
            cred.holder,
            cred.claimTypeHash,
            cred.claimSummaryHash,
            cred.issuedAt,
            issuerStillActive
        );
    }

    /// @notice Off-chain party with the salt can check a plaintext match.
    function matchesClaimType(bytes32 _hash, bytes32 salt, string calldata claimType)
        external
        view
        returns (bool)
    {
        Credential memory cred = credentials[_hash];
        if (cred.status == CredentialStatus.None) return false;
        if (keccak256(abi.encodePacked(salt)) != cred.saltHash) return false;
        return keccak256(abi.encodePacked(salt, claimType)) == cred.claimTypeHash;
    }

    function getCredentialCount() external view returns (uint256) {
        return credentialHashes.length;
    }
}
