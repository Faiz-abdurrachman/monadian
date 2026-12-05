/home/faiz/monadian-audit/monadian/contracts/src/MonadianCombat.sol:40: MonadianCombat.setGameContract(address _gameContract) external
/home/faiz/monadian-audit/monadian/contracts/src/MonadianCombat.sol:55: MonadianCombat.fireWeapon(uint256 roundId, address attacker, address target, AttackType weapon, uint8 targetBitPosition) external override onlyGame
/home/faiz/monadian-audit/monadian/contracts/src/MonadianCombat.sol:99: MonadianCombat.consumeInbox(uint256 roundId, address player) external override onlyGame returns (uint64 stones)
/home/faiz/monadian-audit/monadian/contracts/src/MonadianCombat.sol:115: MonadianCombat.consumeFullInbox(uint256 roundId, address player) external override onlyGame returns (uint64 stones, uint8 toxicCharges, bool frostActive)
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:66: MonadianGame.createRound(RoundConfig calldata config) external override returns (uint256 roundId)
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:83: MonadianGame.joinRound(uint256 roundId) external payable override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:90: MonadianGame.joinRoundWithSession(uint256 roundId, address sessionKey, uint64 sessionExpiry) external payable override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:145: MonadianGame.authorizeSessionKey(uint256 roundId, address sessionKey, uint64 expiry) external override
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:159: MonadianGame.revokeSessionKey(uint256 roundId, address sessionKey) external override
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:200: MonadianGame.startRound(uint256 roundId) external override
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:214: MonadianGame.cancelRound(uint256 roundId) external override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:391: MonadianGame.makeMove(uint256 roundId, uint8 pieceSlot, uint8 x, uint8 y) external override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:415: MonadianGame.fireSabotage(uint256 roundId, address target, uint8 targetBitPosition) external override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:429: MonadianGame.fireWeapon(uint256 roundId, address target, AttackType weapon, uint8 targetBitPosition) external override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:478: MonadianGame.claimTimeout(uint256 roundId, address target) external override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianGame.sol:501: MonadianGame.endRoundByTimer(uint256 roundId) external override nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:48: MonadianVault.setGameContract(address _gameContract) external
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:59: MonadianVault.depositEntry(uint256 roundId) external payable override onlyGame
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:71: MonadianVault.depositSponsorBounty(uint256 roundId) external payable override
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:89: MonadianVault.settleWinnerTakesAll(uint256 roundId, address champion) external override onlyGame nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:138: MonadianVault.settleRound(uint256 roundId, address champion, address runnerUp, address thirdPlace) external override onlyGame nonReentrant
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:203: MonadianVault.markCancelled(uint256 roundId) external override onlyGame
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:213: MonadianVault.creditRefund(uint256 roundId, address player, uint256 amount) external override onlyGame
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:229: MonadianVault.claimPrize() external override nonReentrant returns (uint256 amount)
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:245: MonadianVault.claimSponsorRefund(uint256 roundId) external override nonReentrant returns (uint256 amount)
/home/faiz/monadian-audit/monadian/contracts/src/MonadianVault.sol:264: MonadianVault.withdrawTreasury(address payable to) external override nonReentrant returns (uint256 amount)
# 26 entry point(s) in 3 of 5 .sol file(s)
