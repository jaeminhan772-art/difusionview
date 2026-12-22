# RealityView

카메라 한 대 또는 녹화 영상으로 차량 뒤쪽 위의 가상 시점을 만드는 브라우저용 도구입니다. 별도 이미지 생성 API, 로그인, API 키가 필요 없습니다. 영상과 사진은 기기에서 처리합니다.

## 주행 뷰

가로 방향의 전방 영상이나 카메라를 선택합니다. 입체 시점, 전방 원본, 상대 깊이 지도를 전환하고 시점 높이를 조절하거나 화면을 JPEG로 저장할 수 있습니다.

`docs/depth.js`는 별도 스레드에서 [Depth Anything V2 Small ONNX](https://huggingface.co/onnx-community/depth-anything-v2-small/tree/4472b7362082ad9968fee890ca0f1e5aca36b93d) 양자화 모델로 상대 깊이를 계산합니다. `docs/drive.js`는 인접 깊이 지도를 시간적으로 평활화하고 도로 평면 가정과 결합해 가상 시점으로 재투영합니다. 추론 사이에는 최근 깊이를 재사용합니다. 예시는 [Udacity 도로 영상](https://github.com/udacity/CarND-Advanced-Lane-Lines/blob/master/project_video.mp4)의 일부를 변환했습니다. 라이선스는 `docs/lib`에 있습니다.

실측 거리, 물체 인식, 주행 제어 기능은 없습니다. 보이지 않는 영역은 격자이며 자동차는 합성 그림입니다. 단일 카메라의 한계로 가림, 왜곡 및 지연이 있습니다. 실험용으로만 사용하세요.

## 실행

GitHub Pages에서는 `docs` 폴더를 게시합니다. 로컬에서는 Node.js 20 이상에서 `npm ci` 후 `npm run dev`로 정적 사이트를 실행하세요. 카메라와 WebGPU는 HTTPS 또는 localhost가 필요합니다.

## 이미지 스튜디오

1. 오른쪽 위 이미지 스튜디오에서 카메라 권한을 허용하고 한 장을 촬영하거나 사진을 선택합니다.
2. 스타일과 변환 강도를 정합니다. 기본 설명은 영어 프롬프트로 변환됩니다. 직접 작성할 때는 짧은 영어 문구를 권합니다.
3. **디퓨전으로 생성하기**를 누르면 최초 실행 시 [SD-Turbo ONNX 모델](https://huggingface.co/schmuell/sd-turbo-ort-web)을 내려받습니다. 모델은 [비상업적 연구용 이용 조건](https://huggingface.co/schmuell/sd-turbo-ort-web/blob/main/LICENSE)을 따릅니다. 다운로드 용량은 약 2.6GB이며 브라우저의 캐시 여유 공간에 따라 재다운로드할 수 있습니다.
4. 원본과 결과를 비교하고 JPEG로 저장하세요. 최근 8장은 탭을 새로고침하면 사라집니다.

WebGPU `shader-f16` 및 충분한 그래픽 메모리가 필요합니다. 기기나 브라우저에 따라 실행이 실패할 수 있습니다. **필터 적용**은 모델 없이 픽셀 색상과 질감을 변경하는 별도 기능으로 프롬프트를 사용하지 않습니다.

## 구현과 검증

`docs/diffusion.js`에서 CLIP 토큰화, VAE 인코딩, 강도별 노이즈 추가, Euler 방식의 U-Net 디노이징, VAE 복원을 수행합니다. `docs/render.js`는 이 작업을 별도 브라우저 스레드에서 실행합니다. 512×512 작업 영역에서 원본 비율에 맞춰 잘라냅니다. 메인 화면의 비교 예시는 사전에 만든 이미지입니다.

가상 카메라 촬영, 필터 변환, 기록, 다운로드, 토큰화, 미지원 기기 안내를 확인했습니다. 전체 모델 연산과 실제 카메라는 지원 기기에서 추가 검증이 필요합니다.

정적 라이브러리: ONNX Runtime Web 1.22.0, Lucide, Pretendard (라이선스: `docs/lib`). [예시 사진](https://images.unsplash.com/photo-1470770841072-f978cf4d019e)과 스타일 썸네일은 Unsplash 사진을 사용했습니다.
