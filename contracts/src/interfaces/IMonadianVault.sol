// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IMonadianVault {
    event PrizeDistributed(
        uint256 indexed roundId,
        address indexed champion,
        uint256 winnerPayout,
        uint256 runnerUpPayout,
        uint256 thirdPlacePayout,
        uint256 burnedAmount,
        uint256 treasuryAmount
    );

    event PrizeClaimed(address indexed recipient, uint256 amount);
    event RefundCredited(uint256 indexed roundId, address indexed player, uint256 amount);
    event SponsorBountyDeposited(uint256 indexed roundId, address indexed sponsor, uint256 amount);
    event SponsorRefundClaimed(uint256 indexed roundId, address indexed sponsor, uint256 amount);
    event TreasuryWithdrawn(address indexed to, uint256 amount);

    function depositEntry(uint256 roundId) external payable;
    function depositSponsorBounty(uint256 roundId) external payable;

    function settleRound(
        uint256 roundId,
        address champion,
        address runnerUp,
        address thirdPlace
    ) external;

    function settleWinnerTakesAll(
        uint256 roundId,
        address champion
    ) external;

    function markCancelled(uint256 roundId) external;
    function creditRefund(uint256 roundId, address player, uint256 amount) external;

    function claimPrize() external returns (uint256 amount);
    function claimSponsorRefund(uint256 roundId) external returns (uint256 amount);
    function withdrawTreasury(address payable to) external returns (uint256 amount);

    function prizePools(uint256 roundId) external view returns (uint256);
    function isSettled(uint256 roundId) external view returns (bool);
    function isCancelled(uint256 roundId) external view returns (bool);
    function sponsorDeposits(uint256 roundId, address sponsor) external view returns (uint256);
    function claimable(address recipient) external view returns (uint256);
    function totalClaimable() external view returns (uint256);
    function totalBurned() external view returns (uint256);
    function communityTreasury() external view returns (uint256);
}
