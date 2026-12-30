/**
 * ring-bail.js - Ring & Bail 系統
 *
 * 導出 bailRelativeOffset, bailInitialized, ringMesh, bailMesh
 * 導出 createRing(), createBail(), updateRingPosition()
 */

import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { applyCreasedNormals } from './creased-normals.js';

// Ring & Bail 狀態（使用 window.xxx 暴露供外部存取）
// 主體與圓環掛在 window.pendantGroup（佩戴傾斜用，見 pendant-tilt.js）底下；還沒建立時退回 scene。
// 墜頭不進群組：它掛在鏈子上永遠直立，作品繞著懸掛點（圓環內圈最高點）歪，懸掛點在畫面上不動，
// 所以墜頭留在 scene、座標照舊就會剛好停在圓環頂點。
const pendantParent = () => window.ringHolder || window.pendantGroup || window.scene; // 圓環掛在 ringHolder（pendantGroup 的子物件，跟作品一起傾斜）

export let ringMesh = null;
export let bailMesh = null;
export let bailRelativeOffset = new THREE.Vector3();
export let bailInitialized = false;
export let bailLoading = false; // true 期間墜頭 STL 尚未下載/定位完成，呼叫端應擋住加入購物車等操作
let bailLoadId = 0; // 每次 createBail 或 resetBailState 遞增，取消過期的 async STL 結果

function getMaterial(materialType, finish, plating) {
    const mat = window.MATERIALS[materialType] || window.MATERIALS['silver925'];
    const roughness = mat.roughness[finish];
    const finalColor = window.PLATING_COLORS[plating] !== null
        ? window.PLATING_COLORS[plating]
        : mat.color;
    const materialConfig = {
        color: finalColor,
        metalness: mat.metalness,
        roughness: roughness,
        envMapIntensity: finish === 'glossy' ? 2.0 : 1.0
    };
    if (window.envMap) {
        materialConfig.envMap = window.envMap;
    }
    return new THREE.MeshStandardMaterial(materialConfig);
}

export function createRing() {
    // 先移除舊的 ringMesh
    if (ringMesh) {
        ringMesh.removeFromParent();
        ringMesh.geometry?.dispose();
        ringMesh.material?.dispose();
        ringMesh = null;
        // 暴露給佩戴模擬（用於截取墜飾）
        window.ringMesh = null;
    }

    if (!window.mainMesh) return;

    const innerRadius = 1;     // 內半徑 1mm，內徑 2mm
    const tubeRadius = 0.3;     // 管半徑 0.3mm，直徑 0.6mm
    const ringRadius = innerRadius + tubeRadius;  // 外半徑 1.3mm
    const geometry = new THREE.TorusGeometry(ringRadius, tubeRadius, 16, 32);

    // 將 Torus 從 XY 平面轉到 XZ 平面 (站立)
    geometry.rotateX(Math.PI / 2);
    // 移除原本的 Z 軸 90 度旋轉，讓 ring 與 Letter 1 平行（垂直於 Letter 2）
    // geometry.rotateZ(Math.PI / 2);  // 註解掉：原本讓 ring 平行於 Letter 2

    const material = getMaterial(
        document.getElementById('material').value,
        document.getElementById('finish').value,
        document.getElementById('plating').value
    );
    ringMesh = new THREE.Mesh(geometry, material);
    pendantParent().add(ringMesh);
    // 暴露給佩戴模擬（用於截取墜飾）
    window.ringMesh = ringMesh;

    updateRingPosition();
}

// ==========================================
// 🔧 建立 Bail（墜飾上方的環扣）
// ==========================================
export function createBail() {
    // 🔧 如果 bail 已存在且已初始化，只更新位置（不重新建立）
    if (bailMesh && bailInitialized && ringMesh) {
        // Bail 已初始化過，只更新位置（保持相對偏移）
        bailMesh.position.set(
            ringMesh.position.x + bailRelativeOffset.x,
            ringMesh.position.y + bailRelativeOffset.y,
            ringMesh.position.z + bailRelativeOffset.z
        );
        bailMesh.rotation.z = ringMesh.rotation.z;
        console.log(`🔗 Bail 位置已更新（保持偏移）: (${bailMesh.position.x.toFixed(2)}, ${bailMesh.position.y.toFixed(2)}, ${bailMesh.position.z.toFixed(2)})`);
        return Promise.resolve();
    }

    // 舊的 bailMesh 留著參照，等新的載入、加進場景後才移除，避免換作品時墜頭環扣中間有一段時間憑空消失
    // （STL 是非同步載入，若在這裡就先移除，畫面會空白直到載入完成）
    const oldBailMesh = bailMesh;

    if (!window.mainMesh) return Promise.resolve();

    const myBailId = ++bailLoadId;
    bailLoading = true;
    const bailUrl = `assets/models/bail.stl`;
    console.log('🔽 載入 Bail STL:', bailUrl);

    const loader = new STLLoader();
    return new Promise((resolve) => {
    loader.load(
        bailUrl,
        (geometry) => {
            if (myBailId !== bailLoadId) { resolve(); return; } // 已被 reset 或新的 createBail 取代，捨棄
            console.log('✅ Bail STL 載入成功');

            // 計算 geometry 的中心
            geometry.computeBoundingBox();
            const bbox = geometry.boundingBox;
            const center = bbox.getCenter(new THREE.Vector3());

            // 移動到原點（以幾何中心為準）
            geometry.translate(-center.x, -center.y, -center.z);

            // 確保法向量正確（STL 載入後必須重新計算）
            geometry.computeVertexNormals();

            // 分析 bail 的方向：比較 X 和 Y 方向的範圍
            const sizeX = bbox.max.x - bbox.min.x;
            const sizeY = bbox.max.y - bbox.min.y;
            const sizeZ = bbox.max.z - bbox.min.z;

            console.log(`📐 Bail 尺寸: X=${sizeX.toFixed(2)}, Y=${sizeY.toFixed(2)}, Z=${sizeZ.toFixed(2)}`);

            // 套用材質
            const material = getMaterial(
                document.getElementById('material').value,
                document.getElementById('finish').value,
                document.getElementById('plating').value
            );

            bailMesh = new THREE.Mesh(geometry, material);

            // 🔧 Bail 縮放：一步非等比縮放到目標尺寸（寬 4mm，高 6mm）
            const targetBailWidth  = 4; // 目標寬度/深度 4mm
            const targetBailHeight = 6; // 目標高度 6mm
            const scaleXY = targetBailWidth  / Math.max(sizeX, sizeY);
            const scaleZ  = targetBailHeight / sizeZ;
            geometry.scale(scaleXY, scaleXY, scaleZ);
            applyCreasedNormals(geometry); // 縮放後才算

            // 重新計算縮放後的 BBox
            geometry.computeBoundingBox();
            const scaledBbox = geometry.boundingBox;
            const scaledSizeX = scaledBbox.max.x - scaledBbox.min.x;
            const scaledSizeY = scaledBbox.max.y - scaledBbox.min.y;
            const scaledSizeZ = scaledBbox.max.z - scaledBbox.min.z;
            console.log(`🔧 Bail 縮放（非等比）: XY=${scaleXY.toFixed(3)}, Z=${scaleZ.toFixed(3)}`);
            console.log(`📐 Bail 縮放後尺寸: X=${scaledSizeX.toFixed(2)}, Y=${scaledSizeY.toFixed(2)}, Z=${scaledSizeZ.toFixed(2)}`);

            // 定位：Bail 中心點在「圓環現在的 Z」+ bail 高度的一半，不能用 modelTopZ 現算，
            // 否則如果圓環在這個 STL 下載完成前就已經被滑桿拉離預設位置，這裡會無視那個調整，
            // 把墜頭釘在模型頂端、跟圓環對不上（而且這個偏移量之後會被當成基準一路沿用下去）
            // X、Y 跟 Ring 一樣，Z 在 Ring 上方

            if (ringMesh) {
                const bailCenterZ = ringMesh.position.z + scaledSizeZ / 2;
                bailMesh.position.set(
                    ringMesh.position.x,
                    ringMesh.position.y,
                    bailCenterZ
                );
                // Bail STL 是非同步載入的，如果 ringMesh 建立時就已經是非 0° 旋轉（例如還原已儲存的作品），
                // 沒有這行的話 bail 會維持預設 0°，直到下次拖動滑桿觸發 updateRingPosition() 才會轉正
                bailMesh.rotation.z = ringMesh.rotation.z;

                // 🔧 儲存 Bail 與 Ring 的相對位移偏移量（用於聯動）
                bailRelativeOffset.set(
                    bailMesh.position.x - ringMesh.position.x,
                    bailMesh.position.y - ringMesh.position.y,
                    bailMesh.position.z - ringMesh.position.z
                );
                console.log(`🔗 Bail-Ring 相對偏移已儲存: (${bailRelativeOffset.x.toFixed(2)}, ${bailRelativeOffset.y.toFixed(2)}, ${bailRelativeOffset.z.toFixed(2)})`);

                // 🔄 旋轉讓 bail 垂直於 ring
                // 測試後發现代码已经是垂直的，如果需要调整可以修改这里
                // bailMesh.rotation.x = Math.PI / 2; // X 軸旋轉 90 度

                console.log(`🔍 Ring 位置: (${ringMesh.position.x.toFixed(2)}, ${ringMesh.position.y.toFixed(2)}, ${ringMesh.position.z.toFixed(2)})`);
                console.log(`🔍 Bail 位置（中心在ring上方 ${scaledSizeZ/2}mm）: (${bailMesh.position.x.toFixed(2)}, ${bailMesh.position.y.toFixed(2)}, ${bailMesh.position.z.toFixed(2)})`);
            } else {
                bailMesh.position.set(window.modelCenter.x, window.modelCenter.y + 5, window.modelCenter.z);
            }

            // 🔍 Debug: 檢查 bail 狀態
            console.log(`🔍 Bail 可見性: ${bailMesh.visible}, position: (${bailMesh.position.x.toFixed(2)}, ${bailMesh.position.y.toFixed(2)}, ${bailMesh.position.z.toFixed(2)})`);

            // 🔧 標記 Bail 已初始化（之後不再重新建立，只更新位置）
            bailInitialized = true;
            console.log('✅ Bail 已初始化，之後將保持相對偏移');

            window.scene.add(bailMesh);
            window.bailMesh = bailMesh;

            console.log('✅ Bail 已添加到場景');

            // 新的 bail 已經加進場景，現在才安全移除舊的（比照主體字母 mesh 的處理方式）
            if (oldBailMesh) {
                oldBailMesh.removeFromParent();
                oldBailMesh.geometry?.dispose();
                oldBailMesh.material?.dispose();
            }

            // 更新佩戴模擬
            if (typeof window.updateWearingPreview === 'function') {
                window.updateWearingPreview();
            }

            if (myBailId === bailLoadId) bailLoading = false;
            resolve();
        },
        (progress) => {
            console.log(`⏳ Bail 載入進度: ${(progress.loaded / progress.total * 100).toFixed(0)}%`);
        },
        (error) => {
            console.error('❌ Bail STL 載入失敗:', error);
            console.log('⚠️ 繼續使用，不使用 Bail');
            // 新的載入失敗，舊的 bail（如果有）維持留在場景上，總比什麼都沒有好
            if (myBailId === bailLoadId) bailLoading = false;
            resolve();
        }
    );
    });
}

export function resetRingState() {
    if (ringMesh) {
        ringMesh.removeFromParent();
        ringMesh.geometry?.dispose();
        ringMesh.material?.dispose();
        ringMesh = null;
        window.ringMesh = null;
    }
}

export function resetBailState() {
    bailLoadId++; // 取消任何正在飛行中的 STL 載入
    bailLoading = false; // 上面已把它的 bailLoadId 判斷作廢，它的 resolve/false 設定不會再生效，這裡要自己清掉
    if (bailMesh) {
        bailMesh.removeFromParent();
        bailMesh.geometry?.dispose();
        bailMesh.material?.dispose();
        bailMesh = null;
        window.bailMesh = null;
    }
    bailInitialized = false;
}

// 只重置「已初始化」旗標，強制下次 createBail() 走完整重建（換作品後 modelTopZ 不同，
// 舊的 bailRelativeOffset 不能沿用），但刻意不在這裡把舊 bailMesh 從場景移除——
// 留給 createBail() 自己在真正建好新的之後才移除舊的，避免換作品時墜頭環扣中間有一段時間憑空消失
export function resetBailInitFlag() {
    bailInitialized = false;
}

// 直接從儲存資料還原 ring（跳過重新計算，完全複製儲存時的 position/rotation）
export function restoreRingFromSave(savedRing) {
    if (ringMesh) {
        ringMesh.removeFromParent();
        ringMesh.geometry?.dispose();
        ringMesh.material?.dispose();
    }
    ringMesh = savedRing.clone();
    ringMesh.geometry = savedRing.geometry.clone();
    ringMesh.material = savedRing.material.clone();
    pendantParent().add(ringMesh);
    window.ringMesh = ringMesh;
    window.applyPendantTilt?.();
}

// 直接從儲存資料還原 bail（跳過 async STL 下載，完全複製儲存時的 position/rotation）
export function restoreBailFromSave(savedBail, savedRelativeOffset) {
    bailLoadId++; // 取消任何正在飛行中的 STL 載入
    bailLoading = false; // 同上，上面已把它的 bailLoadId 判斷作廢，這裡要自己清掉
    if (bailMesh) {
        bailMesh.removeFromParent();
        bailMesh.geometry?.dispose();
        bailMesh.material?.dispose();
    }
    bailMesh = savedBail.clone();
    bailMesh.geometry = savedBail.geometry.clone();
    bailMesh.material = savedBail.material.clone();
    window.scene.add(bailMesh);
    window.bailMesh = bailMesh;
    bailRelativeOffset.copy(savedRelativeOffset);
    bailInitialized = true;
}

export function updateRingPosition() {
    if (!ringMesh) return;
    const x = parseFloat(document.getElementById('ringX').value);
    // ringY 對應 UI 的 Position Y (Depth)
    const y_depth_adj = parseFloat(document.getElementById('ringY').value);
    // ringZ 對應 UI 的 Position Z (Height)
    const z_height_adj = parseFloat(document.getElementById('ringZ').value);
    const rotation = parseFloat(document.getElementById('ringRotation').value);

    const baseZ = window.modelTopZ + 1.2; // 在 Z (高度) 軸上定位

    // 調整：X 不變, Y 軸為 modelCenter.y + 深度調整, Z 軸為 baseZ + 高度調整
    ringMesh.position.set(window.modelCenter.x + x, window.modelCenter.y + y_depth_adj, baseZ + z_height_adj);

    // 旋轉以 Z 軸為軸心
    ringMesh.rotation.z = (rotation * Math.PI) / 180;

    // 🔗 Bail 聯動：跟隨 Ring 移動（保持相對偏移）
    if (bailMesh && bailRelativeOffset) {
        bailMesh.position.set(
            ringMesh.position.x + bailRelativeOffset.x,
            ringMesh.position.y + bailRelativeOffset.y,
            ringMesh.position.z + bailRelativeOffset.z
        );
        // Bail 跟隨 Ring 旋轉
        bailMesh.rotation.z = ringMesh.rotation.z;
        console.log(`🔗 Bail 已聯動至新位置: (${bailMesh.position.x.toFixed(2)}, ${bailMesh.position.y.toFixed(2)}, ${bailMesh.position.z.toFixed(2)})`);
    }

    // 🔍 Debug: 圓環位置
    console.log('🔍 圓環絕對位置:', {
        x: ringMesh.position.x.toFixed(3),
        y: ringMesh.position.y.toFixed(3),
        z: ringMesh.position.z.toFixed(3),
        rotation: rotation + '°'
    });
    console.log('🔍 模型中心:', {
        x: window.modelCenter.x.toFixed(3),
        y: window.modelCenter.y.toFixed(3),
        z: window.modelCenter.z.toFixed(3)
    });
    console.log('🔍 模型頂部 Z:', window.modelTopZ.toFixed(3));
    console.log('═══════════════════════════════════════');
    window.applyPendantTilt?.(); // 圓環動了 → 重算佩戴傾斜
}