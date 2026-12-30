/**
 * creased-normals.js - 依夾角平滑法向量（目前只給墜頭用）
 *
 * computeVertexNormals() 用在 non-indexed 幾何時，每個三角形各自一個法向量，弧面會出現一格一格的反光。
 * 這裡把距離 0.01mm 內、夾角小於 angleDeg 的面依面積平均：弧面變平滑，超過角度的稜線維持銳利。
 * 只寫入 normal，不改頂點座標。
 */
import * as THREE from 'three';

export function applyCreasedNormals(geometry, angleDeg = 30, radius = 0.01) {
    const pos = geometry.attributes.position;
    if (geometry.index || pos.count % 3 !== 0) { geometry.computeVertexNormals(); return geometry; }

    const n = pos.count, cosLimit = Math.cos(angleDeg * Math.PI / 180), r2 = radius * radius, cell = radius * 4;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { p[i * 3] = pos.getX(i); p[i * 3 + 1] = pos.getY(i); p[i * 3 + 2] = pos.getZ(i); }

    // 每個三角形的法向量與面積
    const fn = new Float32Array(n), area = new Float32Array(n / 3);
    for (let t = 0; t < n / 3; t++) {
        const o = t * 9;
        const ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2];
        const vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, len = Math.hypot(x, y, z);
        area[t] = len;
        if (len > 0) { fn[t * 3] = x / len; fn[t * 3 + 1] = y / len; fn[t * 3 + 2] = z / len; }
    }

    // 空間格子：格子邊長是搜尋半徑的 4 倍，每個點最多查 8 格
    const hash = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0;
    const grid = new Map(), g = v => Math.floor(v / cell);
    for (let i = 0; i < n; i++) {
        const h = hash(g(p[i * 3]), g(p[i * 3 + 1]), g(p[i * 3 + 2])), list = grid.get(h);
        if (list) list.push(i); else grid.set(h, [i]);
    }

    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        const px = p[i * 3], py = p[i * 3 + 1], pz = p[i * 3 + 2], t = Math.floor(i / 3) * 3;
        const fx = fn[t], fy = fn[t + 1], fz = fn[t + 2];
        const x0 = g(px - radius), x1 = g(px + radius), y0 = g(py - radius), y1 = g(py + radius), z0 = g(pz - radius), z1 = g(pz + radius);
        let x = 0, y = 0, z = 0;
        for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (let c = z0; c <= z1; c++) {
            const list = grid.get(hash(a, b, c));
            if (!list) continue;
            for (const j of list) {
                const dx = p[j * 3] - px, dy = p[j * 3 + 1] - py, dz = p[j * 3 + 2] - pz;
                if (dx * dx + dy * dy + dz * dz > r2) continue;
                const q = Math.floor(j / 3), w = area[q], qx = fn[q * 3], qy = fn[q * 3 + 1], qz = fn[q * 3 + 2];
                if (qx * fx + qy * fy + qz * fz > cosLimit) { x += qx * w; y += qy * w; z += qz * w; }
            }
        }
        const len = Math.hypot(x, y, z);
        if (len > 0) { out[i * 3] = x / len; out[i * 3 + 1] = y / len; out[i * 3 + 2] = z / len; }
        else { out[i * 3] = fx; out[i * 3 + 1] = fy; out[i * 3 + 2] = fz; }
    }
    geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    return geometry;
}
