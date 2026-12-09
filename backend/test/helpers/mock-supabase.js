/**
 * In-memory stand-in for the Supabase Storage client, so tests never touch the real project.
 * Supports exactly the calls the storage services use. remove() exists only for Care Guide images
 * (guideImage.service.js); every call is recorded so tests can check nothing else is deleted.
 */
function createMockSupabase({ bucket = null } = {}) {
  const objects = new Map();
  const calls = { upload: [], signed: [], createBucket: [], updateBucket: [], remove: [] };
  let bucketState = bucket;
  const api = { objects, calls, failNextUpload: false };

  const bucketApi = {
    async upload(key, body, opts) {
      calls.upload.push({ key, opts, size: body.length });
      if (api.failNextUpload) {
        api.failNextUpload = false;
        return { data: null, error: { statusCode: '500', message: 'Simulated storage outage' } };
      }
      if (objects.has(key)) return { data: null, error: { statusCode: '409', message: 'The resource already exists' } };
      objects.set(key, Buffer.from(body));
      return { data: { path: key }, error: null };
    },
    async remove(keys) {
      calls.remove.push([...keys]);
      for (const k of keys) objects.delete(k);
      return { data: keys.map((name) => ({ name })), error: null };
    },
    async createSignedUrl(key, expiresIn) {
      calls.signed.push({ key, expiresIn });
      if (!objects.has(key)) return { data: null, error: { message: 'Object not found' } };
      return { data: { signedUrl: `https://mock.supabase.co/storage/v1/object/sign/pawpal-images/${key}?token=test` }, error: null };
    },
  };

  return Object.assign(api, {
    storage: {
      from: () => bucketApi,
      async getBucket() {
        return bucketState ? { data: bucketState, error: null } : { data: null, error: { message: 'Bucket not found' } };
      },
      async createBucket(id, settings) {
        calls.createBucket.push({ id, settings });
        bucketState = { id, ...settings };
        return { data: { name: id }, error: null };
      },
      async updateBucket(id, settings) {
        calls.updateBucket.push({ id, settings });
        bucketState = { ...bucketState, ...settings };
        return { data: { message: 'ok' }, error: null };
      },
    },
  });
}

module.exports = { createMockSupabase };
