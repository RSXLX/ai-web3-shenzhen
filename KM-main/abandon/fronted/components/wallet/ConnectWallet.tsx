'use client'

import React from 'react'
import { ConnectButton, Connector } from '@ant-design/web3'

export default function ConnectWallet() {
  return (
    <Connector>
      <ConnectButton />
    </Connector>
  )
}