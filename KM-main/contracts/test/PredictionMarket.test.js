const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("PredictionMarket", function () {
  let owner, user1, user2;
  let token, market;

  beforeEach(async () => {
    [owner, user1, user2] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("KMARKToken");
    token = await Token.deploy();
    await token.waitForDeployment();

    const Market = await ethers.getContractFactory("PredictionMarket");
    market = await Market.deploy(await token.getAddress(), owner.address);
    await market.waitForDeployment();

    await token.mint(user1.address, ethers.parseEther("1000"));
    await token.mint(user2.address, ethers.parseEther("1000"));
    await token.connect(user1).approve(await market.getAddress(), ethers.parseEther("1000"));
    await token.connect(user2).approve(await market.getAddress(), ethers.parseEther("1000"));
  });

  it.skip("creates, activates, bets, settles and claims", async () => {
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    const start = now + 2;
    const end = start + 5;
    const tx = await market.createMarket("TeamA vs TeamB", "desc", "TeamA", "TeamB", start, end);
    const rc = await tx.wait();
    const evt = rc.logs.find(l => l.fragment && l.fragment.name === "MarketCreated");
    const marketId = evt ? Number(evt.args[0]) : 1;

    await ethers.provider.send("evm_increaseTime", [3]);
    await ethers.provider.send("evm_mine", []);
    await market.updateMarketStatus(marketId, 1);
    await market.setDefaultPlatformFeeRate(0);

    const orderOdds = 100;
    const orderAmt = ethers.parseEther("10");
    await expect(market.connect(user1).placeBet(marketId, orderAmt, 0, orderOdds, 5)).to.emit(market, "BetPlaced");
    await token.mint(await market.getAddress(), ethers.parseEther("10000"));

    await ethers.provider.send("evm_increaseTime", [10]);
    await ethers.provider.send("evm_mine", []);
    await market.settleMarket(marketId, 1);

    const orderIds = await market.getUserOrders(user1.address);
    const orderId = Number(orderIds[0]);
    const order = await market.getOrder(orderId);
    expect(order.settled).to.equal(true);
  });
});