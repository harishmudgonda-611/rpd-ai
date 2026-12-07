import test from 'node:test';
import assert from 'node:assert/strict';
import { materializeAsset } from './materializer.js';

test('materializeAsset safely handles unavailable public image hosts', async () => {
  const url = 'https://cdn.example.com/products/pink-top.jpg';
  const asset = await materializeAsset(url);
  assert.equal(asset.originalUrl, url);
  assert.equal(asset.localPath, url);
  assert.equal(asset.success, false);
});

test('materializeAsset refuses loopback and private-network image URLs', async () => {
  for (const url of [
    'https://127.0.0.1/private.jpg',
    'https://10.0.0.1/private.jpg',
    'https://192.168.1.1/private.jpg',
    'https://[::1]/private.jpg',
  ]) {
    const asset = await materializeAsset(url);
    assert.equal(asset.success, false, url);
    assert.equal(asset.localPath, url, url);
  }
});

test('materializeAsset passes local relative paths untouched', async () => {
  const asset = await materializeAsset('data/images/local.png');
  assert.equal(asset.localPath, 'data/images/local.png');
  assert.equal(asset.success, true);
});
