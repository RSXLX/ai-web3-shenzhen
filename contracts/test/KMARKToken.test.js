const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-toolbox/network-helpers");

describe("KMARKToken", function () {
  // Fixture: 部署合约
  async function deployTokenFixture() {
    const [owner, addr1, addr2, addr3] = await ethers.getSigners();

    const KMARKToken = await ethers.getContractFactory("KMARKToken");
    const token = await KMARKToken.deploy();

    return { token, owner, addr1, addr2, addr3 };
  }

  describe("部署", function () {
    it("应该正确设置代币名称和符号", async function () {
      const { token } = await loadFixture(deployTokenFixture);

      expect(await token.name()).to.equal("KMarket Token");
      expect(await token.symbol()).to.equal("KMARK");
      expect(await token.decimals()).to.equal(18);
    });

    it("应该将初始供应量分配给部署者", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);

      const initialSupply = ethers.parseEther("1000000000"); // 10亿
      expect(await token.totalSupply()).to.equal(initialSupply);
      expect(await token.balanceOf(owner.address)).to.equal(initialSupply);
    });

    it("应该设置正确的最大供应量", async function () {
      const { token } = await loadFixture(deployTokenFixture);

      const maxSupply = ethers.parseEther("10000000000"); // 100亿
      expect(await token.MAX_SUPPLY()).to.equal(maxSupply);
    });

    it("部署者应该是合约所有者", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);

      expect(await token.owner()).to.equal(owner.address);
    });
  });

  describe("铸造功能", function () {
    it("所有者应该能够铸造新代币", async function () {
      const { token, owner, addr1 } = await loadFixture(deployTokenFixture);

      const mintAmount = ethers.parseEther("1000");
      await token.mint(addr1.address, mintAmount);

      expect(await token.balanceOf(addr1.address)).to.equal(mintAmount);
    });

    it("非所有者不应该能够铸造代币", async function () {
      const { token, addr1, addr2 } = await loadFixture(deployTokenFixture);

      const mintAmount = ethers.parseEther("1000");
      await expect(token.connect(addr1).mint(addr2.address, mintAmount)).to.be.reverted;
    });

    it("不应该能够铸造超过最大供应量", async function () {
      const { token, owner, addr1 } = await loadFixture(deployTokenFixture);

      const maxSupply = await token.MAX_SUPPLY();
      const currentSupply = await token.totalSupply();
      const excessAmount = maxSupply - currentSupply + ethers.parseEther("1");

      await expect(token.mint(addr1.address, excessAmount)).to.be.revertedWith("KMARKToken: exceeds max supply");
    });

    it("不应该能够铸造到零地址", async function () {
      const { token } = await loadFixture(deployTokenFixture);

      await expect(token.mint(ethers.ZeroAddress, ethers.parseEther("1000"))).to.be.revertedWith(
        "KMARKToken: mint to zero address"
      );
    });
  });

  describe("销毁功能", function () {
    it("所有者应该能够销毁自己的代币", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);

      const burnAmount = ethers.parseEther("1000");
      const initialBalance = await token.balanceOf(owner.address);

      await token.burn(burnAmount);

      expect(await token.balanceOf(owner.address)).to.equal(initialBalance - burnAmount);
    });

    it("非所有者不应该能够调用burn函数", async function () {
      const { token, addr1 } = await loadFixture(deployTokenFixture);

      await expect(token.connect(addr1).burn(ethers.parseEther("1000"))).to.be.reverted;
    });

    it("不应该能够销毁超过余额的代币", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);

      const balance = await token.balanceOf(owner.address);
      const excessAmount = balance + ethers.parseEther("1");

      await expect(token.burn(excessAmount)).to.be.revertedWith("KMARKToken: insufficient balance to burn");
    });
  });

  describe("暂停功能", function () {
    it("所有者应该能够暂停转账", async function () {
      const { token, owner } = await loadFixture(deployTokenFixture);

      await token.setPaused(true);
      expect(await token.paused()).to.equal(true);
    });

    it("暂停后不应该能够转账", async function () {
      const { token, owner, addr1 } = await loadFixture(deployTokenFixture);

      await token.setPaused(true);

      await expect(token.transfer(addr1.address, ethers.parseEther("100"))).to.be.revertedWith(
        "KMARKToken: token transfers paused"
      );
    });

    it("恢复后应该能够正常转账", async function () {
      const { token, owner, addr1 } = await loadFixture(deployTokenFixture);

      await token.setPaused(true);
      await token.setPaused(false);

      await expect(token.transfer(addr1.address, ethers.parseEther("100"))).to.not.be.reverted;
    });

    it("非所有者不应该能够设置暂停状态", async function () {
      const { token, addr1 } = await loadFixture(deployTokenFixture);

      await expect(token.connect(addr1).setPaused(true)).to.be.reverted;
    });
  });

  describe("批量转账", function () {
    it("应该能够执行批量转账", async function () {
      const { token, owner, addr1, addr2, addr3 } = await loadFixture(deployTokenFixture);

      const recipients = [addr1.address, addr2.address, addr3.address];
      const amounts = [ethers.parseEther("100"), ethers.parseEther("200"), ethers.parseEther("300")];

      await token.batchTransfer(recipients, amounts);

      expect(await token.balanceOf(addr1.address)).to.equal(amounts[0]);
      expect(await token.balanceOf(addr2.address)).to.equal(amounts[1]);
      expect(await token.balanceOf(addr3.address)).to.equal(amounts[2]);
    });

    it("批量转账应该触发事件", async function () {
      const { token, owner, addr1, addr2 } = await loadFixture(deployTokenFixture);

      const recipients = [addr1.address, addr2.address];
      const amounts = [ethers.parseEther("100"), ethers.parseEther("200")];
      const totalAmount = amounts[0] + amounts[1];

      await expect(token.batchTransfer(recipients, amounts))
        .to.emit(token, "BatchTransfer")
        .withArgs(owner.address, totalAmount, recipients.length);
    });

    it("数组长度不匹配应该失败", async function () {
      const { token, addr1, addr2 } = await loadFixture(deployTokenFixture);

      const recipients = [addr1.address, addr2.address];
      const amounts = [ethers.parseEther("100")];

      await expect(token.batchTransfer(recipients, amounts)).to.be.revertedWith("KMARKToken: arrays length mismatch");
    });

    it("余额不足应该失败", async function () {
      const { token, owner, addr1, addr2 } = await loadFixture(deployTokenFixture);

      const balance = await token.balanceOf(owner.address);
      const recipients = [addr1.address, addr2.address];
      const amounts = [balance, ethers.parseEther("1")];

      await expect(token.batchTransfer(recipients, amounts)).to.be.revertedWith(
        "KMARKToken: insufficient balance for batch transfer"
      );
    });

    it("超过最大批量大小应该失败", async function () {
      const { token, addr1 } = await loadFixture(deployTokenFixture);

      const recipients = new Array(51).fill(addr1.address);
      const amounts = new Array(51).fill(ethers.parseEther("1"));

      await expect(token.batchTransfer(recipients, amounts)).to.be.revertedWith("KMARKToken: too many recipients");
    });
  });

  describe("标准ERC20功能", function () {
    it("应该能够转账", async function () {
      const { token, owner, addr1 } = await loadFixture(deployTokenFixture);

      const transferAmount = ethers.parseEther("100");
      await token.transfer(addr1.address, transferAmount);

      expect(await token.balanceOf(addr1.address)).to.equal(transferAmount);
    });

    it("应该能够授权和转账", async function () {
      const { token, owner, addr1, addr2 } = await loadFixture(deployTokenFixture);

      const amount = ethers.parseEther("100");

      await token.approve(addr1.address, amount);
      expect(await token.allowance(owner.address, addr1.address)).to.equal(amount);

      await token.connect(addr1).transferFrom(owner.address, addr2.address, amount);
      expect(await token.balanceOf(addr2.address)).to.equal(amount);
    });
  });

  describe("版本信息", function () {
    it("应该返回正确的版本号", async function () {
      const { token } = await loadFixture(deployTokenFixture);

      expect(await token.version()).to.equal("1.0.0");
    });
  });
});
