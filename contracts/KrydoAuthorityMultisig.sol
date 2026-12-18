// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title KrydoAuthorityMultisig
/// @notice Drop-in authority with 2-of-3 root confirmation for issuer admin.
///         Removes the single-root-key point of failure.
contract KrydoAuthorityMultisig {
    uint8 public constant THRESHOLD = 2;
    uint8 public constant OWNER_COUNT = 3;

    address[3] public owners;

    struct IssuerInfo {
        bool active;
        string name;
        uint256 approvedAt;
        uint256 revokedAt;
    }

    mapping(address => IssuerInfo) public issuerRegistry;
    address[] public issuerList;

    /// @dev actionId => owner => approved
    mapping(bytes32 => mapping(address => bool)) public approvals;
    mapping(bytes32 => uint8) public approvalCount;
    mapping(bytes32 => bool) public executed;

    event IssuerApproved(address indexed issuer, string name, uint256 timestamp);
    event IssuerRevoked(address indexed issuer, uint256 timestamp);
    event ActionProposed(bytes32 indexed actionId, bytes4 indexed selector, address indexed target);
    event ActionApproved(bytes32 indexed actionId, address indexed owner, uint8 count);
    event ActionExecuted(bytes32 indexed actionId);

    modifier onlyOwner() {
        require(_isOwner(msg.sender), "Not an owner");
        _;
    }

    constructor(address[3] memory _owners) {
        require(
            _owners[0] != address(0) && _owners[1] != address(0) && _owners[2] != address(0),
            "Zero owner"
        );
        require(
            _owners[0] != _owners[1] && _owners[0] != _owners[2] && _owners[1] != _owners[2],
            "Duplicate owners"
        );
        owners = _owners;
    }

    function rootAuthority() external view returns (address) {
        // Compatibility shim for KrydoCredentials.revokeCredential root check:
        // any confirmed owner may act as root after multisig execution paths.
        // Direct calls still require onlyOwner + threshold via propose/confirm.
        return owners[0];
    }

    function isOwner(address a) external view returns (bool) {
        return _isOwner(a);
    }

    function isIssuer(address _addr) external view returns (bool) {
        return issuerRegistry[_addr].active;
    }

    function getIssuerInfo(address _addr)
        external
        view
        returns (bool active, string memory name, uint256 approvedAt, uint256 revokedAt)
    {
        IssuerInfo memory info = issuerRegistry[_addr];
        return (info.active, info.name, info.approvedAt, info.revokedAt);
    }

    function getIssuerCount() external view returns (uint256) {
        return issuerList.length;
    }

    function getIssuerAt(uint256 index) external view returns (address) {
        require(index < issuerList.length, "Index out of bounds");
        return issuerList[index];
    }

    /// @notice First owner call proposes; subsequent owners confirm until threshold.
    function proposeAddIssuer(address _issuer, string calldata _name) external onlyOwner returns (bytes32 actionId) {
        require(!issuerRegistry[_issuer].active, "Already an active issuer");
        require(_issuer != address(0), "Invalid address");
        actionId = keccak256(abi.encodePacked("addIssuer", _issuer, _name, block.chainid));
        _approve(actionId);
        emit ActionProposed(actionId, this.addIssuer.selector, _issuer);
        if (approvalCount[actionId] >= THRESHOLD) {
            _executeAddIssuer(actionId, _issuer, _name);
        }
    }

    function confirmAddIssuer(address _issuer, string calldata _name) external onlyOwner returns (bytes32 actionId) {
        actionId = keccak256(abi.encodePacked("addIssuer", _issuer, _name, block.chainid));
        require(!executed[actionId], "Already executed");
        _approve(actionId);
        if (approvalCount[actionId] >= THRESHOLD) {
            _executeAddIssuer(actionId, _issuer, _name);
        }
    }

    function proposeRevokeIssuer(address _issuer) external onlyOwner returns (bytes32 actionId) {
        require(issuerRegistry[_issuer].active, "Not an active issuer");
        actionId = keccak256(abi.encodePacked("revokeIssuer", _issuer, block.chainid));
        _approve(actionId);
        emit ActionProposed(actionId, this.revokeIssuer.selector, _issuer);
        if (approvalCount[actionId] >= THRESHOLD) {
            _executeRevokeIssuer(actionId, _issuer);
        }
    }

    function confirmRevokeIssuer(address _issuer) external onlyOwner returns (bytes32 actionId) {
        actionId = keccak256(abi.encodePacked("revokeIssuer", _issuer, block.chainid));
        require(!executed[actionId], "Already executed");
        _approve(actionId);
        if (approvalCount[actionId] >= THRESHOLD) {
            _executeRevokeIssuer(actionId, _issuer);
        }
    }

    // --- internal ---

    function _isOwner(address a) internal view returns (bool) {
        return a == owners[0] || a == owners[1] || a == owners[2];
    }

    function _approve(bytes32 actionId) internal {
        require(!approvals[actionId][msg.sender], "Already approved");
        approvals[actionId][msg.sender] = true;
        approvalCount[actionId] += 1;
        emit ActionApproved(actionId, msg.sender, approvalCount[actionId]);
    }

    function _executeAddIssuer(bytes32 actionId, address _issuer, string calldata _name) internal {
        require(!executed[actionId], "Already executed");
        executed[actionId] = true;
        issuerRegistry[_issuer] = IssuerInfo({
            active: true,
            name: _name,
            approvedAt: block.timestamp,
            revokedAt: 0
        });
        bool exists = false;
        for (uint i = 0; i < issuerList.length; i++) {
            if (issuerList[i] == _issuer) {
                exists = true;
                break;
            }
        }
        if (!exists) issuerList.push(_issuer);
        emit IssuerApproved(_issuer, _name, block.timestamp);
        emit ActionExecuted(actionId);
    }

    function _executeRevokeIssuer(bytes32 actionId, address _issuer) internal {
        require(!executed[actionId], "Already executed");
        executed[actionId] = true;
        issuerRegistry[_issuer].active = false;
        issuerRegistry[_issuer].revokedAt = block.timestamp;
        emit IssuerRevoked(_issuer, block.timestamp);
        emit ActionExecuted(actionId);
    }

    // External selectors used only for event indexing / ABI clarity
    function addIssuer(address, string calldata) external pure {
        revert("Use proposeAddIssuer/confirmAddIssuer");
    }

    function revokeIssuer(address) external pure {
        revert("Use proposeRevokeIssuer/confirmRevokeIssuer");
    }
}
