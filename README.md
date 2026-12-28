# Jaye Entertainment · EFM DESK 2027

Jaye에서 직접 소유하고 운영하는 베를린 영화 마켓 업무 앱입니다. 작품과 일정, 메모, 연락처, 사용자 목록은 비어 있습니다. EFM 상영 시설 5곳과 상영관 후보 23개, 베를린 지도, 엑셀 양식은 기본 제공됩니다.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/inlang2018/jaye-efm-desk)

## 처음 설치할 때

1. 위 버튼을 한 번 누르고 Jaye에서 관리하는 Cloudflare 계정과 GitHub 또는 GitLab 계정을 연결합니다. 소스 복사본은 가능하면 비공개로 만들고, 새 D1 데이터베이스를 선택합니다. 설치와 운영 권한은 Jaye 내부에만 부여하세요.
2. 설치 화면의 비밀값 `JAYE_ADMIN_PASSWORD`에 Jaye 관리자가 새로 만든 비밀번호를 입력합니다. 16~256자이며 다른 계정에서 사용하지 않는 충분히 긴 임의의 비밀번호를 권장합니다. 소스 파일이나 일반 환경 변수에 입력하지 마세요.
3. 기본 빌드 및 배포 명령을 유지하고 **Deploy**를 누릅니다. 배포가 끝나면 Cloudflare가 표시하는 앱 주소를 열어 위 비밀번호로 로그인합니다. 이때부터는 해당 앱 주소를 사용합니다. 설치 버튼을 다시 누르면 별도의 앱이 생성될 수 있습니다.

## 사용자와 데이터 관리

- 관리자는 스크리닝 담당자입니다. 설정의 **사용자 관리**에서 미팅 담당자와 조회 사용자에게 각각 접속 비밀번호를 발급할 수 있습니다. 발급 직후에만 표시되므로 당사자에게 안전하게 전달하세요. 별도 초대 메일은 발송되지 않습니다.
- 관리자의 비밀번호는 Cloudflare의 해당 Worker 비밀값을 교체하여 변경합니다. 기존 관리 세션은 새 비밀값이 적용되면 만료됩니다. 미팅 담당자와 조회 사용자의 권한은 앱에서 회수합니다.
- 오프라인 보관함은 기기마다 별도 PIN이 필요합니다. 권한 회수 후에도 연결이 끊긴 기기에는 이전 저장본이 최대 7일 남을 수 있습니다. 공용 기기에서는 보관함을 사용하지 마세요.
- Gmail 메모 전달과 TMDB 연동은 필요할 때 Jaye 전용 계정 정보로 설정합니다. 기존 운영자의 메일, 사용자, 토큰, 서버 연결은 포함되어 있지 않습니다. 필름레이더 실시간 가져오기는 별도 승인된 연동처를 설정할 때만 동작합니다. 엑셀 파일은 직접 가져올 수 있습니다.
- 운영 데이터와 앱이 사용하는 미디어 암호화 키는 Jaye 소유의 D1에 보관됩니다. 백업과 접근 권한을 함께 관리하세요. 앱 운영 자료나 비밀값을 이 공개 저장소에 올리지 마세요.

## 자료 출처

지도 데이터 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). 가공한 지리 데이터와 경로 그래프도 동일한 조건으로 제공합니다. 세부 출처는 `public/desk/map11-data/provenance.json`에 있습니다. 시설 안내는 [European Film Market](https://www.efm-berlinale.de/en/screenings/screening-facilities/screening-facilities.html)을 참고했습니다. 상영관 후보와 실제 운영 일정은 다를 수 있습니다. ExcelJS 라이선스는 `public/desk/vendor/exceljs-LICENSE.txt`에 있습니다.
