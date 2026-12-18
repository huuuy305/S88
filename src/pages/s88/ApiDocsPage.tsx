import React, { useContext, useState } from 'react';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Card, {
	CardBody,
	CardHeader,
	CardLabel,
	CardSubTitle,
	CardTitle,
} from '../../components/bootstrap/Card';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import Input from '../../components/bootstrap/forms/Input';
import Spinner from '../../components/bootstrap/Spinner';
import showNotification from '../../components/extras/showNotification';
import AuthContext from '../../contexts/authContext';
import { apiRequest, copyTextToClipboard } from '../../services/api';

const ApiDocsPage = () => {
	const { currentUser, refreshUser } = useContext(AuthContext);
	const [showKey, setShowKey] = useState<boolean>(false);
	const [regenLoading, setRegenLoading] = useState<boolean>(false);
	const [testLoading, setTestLoading] = useState<boolean>(false);
	const [testOutput, setTestOutput] = useState<string>('');

	const apiEndpoint = `${window.location.origin}/api/v2`;
	const apiKey = currentUser?.api_key || 'YOUR_API_KEY';

	const handleRegenerateKey = async () => {
		setRegenLoading(true);
		try {
			await apiRequest<{ api_key: string }>('/api/auth/regenerate-api-key', {
				method: 'POST',
			});
			await refreshUser();
			showNotification(
				'Đã tạo API Key mới',
				'Key cũ đã bị vô hiệu hóa để đảm bảo an toàn.',
				'success',
			);
		} catch (err: any) {
			showNotification('Lỗi tạo API Key', err.message, 'danger');
		} finally {
			setRegenLoading(false);
		}
	};

	const runLiveTest = async (action: 'balance' | 'services') => {
		setTestLoading(true);
		try {
			const res = await fetch('/api/v2', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ key: apiKey, action }),
			});
			const data = await res.json();
			const preview = Array.isArray(data) ? data.slice(0, 4) : data;
			setTestOutput(
				JSON.stringify(preview, null, 2) +
					(Array.isArray(data) && data.length > 4
						? `\n// ... còn ${data.length - 4} dịch vụ khác`
						: ''),
			);
		} catch (err: any) {
			setTestOutput(`Error: ${err.message}`);
		} finally {
			setTestLoading(false);
		}
	};

	const curlExample = `curl -X POST "${apiEndpoint}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "key": "${showKey ? apiKey : 'YOUR_S88_API_KEY'}",
    "action": "add",
    "service": 101,
    "link": "https://www.facebook.com/post/123456",
    "quantity": 1000
  }'`;

	return (
		<PageWrapper title='Tài liệu API V2'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Code' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>
							Tài liệu kết nối S88 API V2 (Chuẩn Đại lý &amp; Tự động hóa)
						</div>
						<div className='small text-muted'>
							Tương thích 100% chuẩn API V2 cho đại lý, web con và hệ thống tự động
							hóa
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<span className='badge bg-l10-success text-success px-3 py-2'>
						POST /api/v2 • JSON
					</span>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<div className='row g-4 mb-4'>
					<div className='col-lg-7'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='VpnKey' iconColor='primary'>
									<CardTitle>Thông tin kết nối & API Key cá nhân</CardTitle>
									<CardSubTitle>
										Không chia sẻ API Key công khai ở mã nguồn phía trình duyệt
									</CardSubTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='mb-3'>
									<div className='small fw-bold mb-1'>API Endpoint URL</div>
									<div className='d-flex gap-2'>
										<Input readOnly value={apiEndpoint} />
										<Button
											color='primary'
											isLight
											icon='ContentCopy'
											onClick={async () => {
												await copyTextToClipboard(apiEndpoint);
												showNotification(
													'Đã sao chép',
													apiEndpoint,
													'info',
												);
											}}>
											Copy
										</Button>
									</div>
								</div>

								<div className='mb-3'>
									<div className='small fw-bold mb-1'>API Key của bạn</div>
									<div className='d-flex gap-2 flex-wrap'>
										<Input
											readOnly
											type={showKey ? 'text' : 'password'}
											value={apiKey}
											className='flex-grow-1'
										/>
										<Button
											color='light'
											icon={showKey ? 'VisibilityOff' : 'Visibility'}
											onClick={() => setShowKey(!showKey)}
										/>
										<Button
											color='primary'
											isLight
											icon='ContentCopy'
											onClick={async () => {
												await copyTextToClipboard(apiKey);
												showNotification(
													'Đã sao chép API Key',
													'Giữ bảo mật key này nhé!',
													'info',
												);
											}}>
											Copy Key
										</Button>
										<Button
											color='warning'
											isLight
											icon='Refresh'
											isDisable={regenLoading}
											onClick={handleRegenerateKey}>
											{regenLoading && <Spinner isSmall inButton isGrow />}
											Đổi Key mới
										</Button>
									</div>
								</div>

								<div className='row g-2 small'>
									<div className='col-sm-4'>
										<div className='p-2 rounded-2 bg-l10-light'>
											Method: <strong>POST</strong>
										</div>
									</div>
									<div className='col-sm-4'>
										<div className='p-2 rounded-2 bg-l10-light'>
											Format: <strong>JSON</strong>
										</div>
									</div>
									<div className='col-sm-4'>
										<div className='p-2 rounded-2 bg-l10-light'>
											Tiền tệ: <strong>VND</strong>
										</div>
									</div>
								</div>
							</CardBody>
						</Card>
					</div>

					{/* Interactive Live API Tester */}
					<div className='col-lg-5'>
						<Card stretch className='border-0 shadow-sm mb-0'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Bolt' iconColor='success'>
									<CardTitle>Thử nghiệm API trực tiếp</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='d-flex gap-2 mb-3 flex-wrap'>
									<Button
										size='sm'
										color='success'
										isLight
										isDisable={testLoading}
										onClick={() => runLiveTest('balance')}>
										Test action=balance
									</Button>
									<Button
										size='sm'
										color='info'
										isLight
										isDisable={testLoading}
										onClick={() => runLiveTest('services')}>
										Test action=services
									</Button>
								</div>
								<pre
									className='p-3 rounded-3 bg-dark text-light small mb-0'
									style={{ minHeight: 170, maxHeight: 230, overflowY: 'auto' }}>
									{testLoading
										? 'Đang gọi /api/v2...'
										: testOutput ||
										  '// Bấm nút bên trên để kiểm tra phản hồi JSON thực tế từ server S88'}
								</pre>
							</CardBody>
						</Card>
					</div>
				</div>

				{/* API Action Spec Table */}
				<div className='row g-4'>
					<div className='col-lg-7'>
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='ListAlt' iconColor='primary'>
									<CardTitle>Các hành động (Actions) được hỗ trợ</CardTitle>
								</CardLabel>
							</CardHeader>
							<CardBody>
								<div className='table-responsive'>
									<table className='table table-modern align-middle mb-0'>
										<thead>
											<tr>
												<th>Action</th>
												<th>Tham số bắt buộc</th>
												<th>Phản hồi mẫu</th>
											</tr>
										</thead>
										<tbody>
											<tr>
												<td>
													<code>services</code>
												</td>
												<td className='small'>
													<code>key</code>,{' '}
													<code>action: &quot;services&quot;</code>
												</td>
												<td className='small'>
													<code>
														[&#123; service, name, category, rate, min,
														max, refill &#125;]
													</code>
												</td>
											</tr>
											<tr>
												<td>
													<code>balance</code>
												</td>
												<td className='small'>
													<code>key</code>,{' '}
													<code>action: &quot;balance&quot;</code>
												</td>
												<td className='small'>
													<code>
														&#123; &quot;balance&quot;:
														&quot;585000&quot;, &quot;currency&quot;:
														&quot;VND&quot; &#125;
													</code>
												</td>
											</tr>
											<tr>
												<td>
													<code>add</code>
												</td>
												<td className='small'>
													<code>key</code>,{' '}
													<code>action: &quot;add&quot;</code>,{' '}
													<code>service</code>, <code>link</code>,{' '}
													<code>quantity</code>
												</td>
												<td className='small'>
													<code>
														&#123; &quot;order&quot;: 105 &#125;
													</code>
												</td>
											</tr>
											<tr>
												<td>
													<code>status</code>
												</td>
												<td className='small'>
													<code>key</code>,{' '}
													<code>action: &quot;status&quot;</code>,{' '}
													<code>order</code> (hoặc <code>orders</code> tối
													đa 100 ID)
												</td>
												<td className='small'>
													<code>
														&#123; charge, start_count, status, remains
														&#125;
													</code>
												</td>
											</tr>
											<tr>
												<td>
													<code>refill</code>
												</td>
												<td className='small'>
													<code>key</code>,{' '}
													<code>action: &quot;refill&quot;</code>,{' '}
													<code>order</code>
												</td>
												<td className='small'>
													<code>
														&#123; &quot;refill&quot;:
														&quot;RF-123456&quot; &#125;
													</code>
												</td>
											</tr>
											<tr>
												<td>
													<code>refill_status</code>
												</td>
												<td className='small'>
													<code>key</code>,{' '}
													<code>action: &quot;refill_status&quot;</code>,{' '}
													<code>refill</code>
												</td>
												<td className='small'>
													<code>
														&#123; &quot;status&quot;:
														&quot;Completed&quot; &#125;
													</code>
												</td>
											</tr>
										</tbody>
									</table>
								</div>
							</CardBody>
						</Card>
					</div>

					<div className='col-lg-5'>
						<Card className='border-0 shadow-sm'>
							<CardHeader borderSize={1}>
								<CardLabel icon='Code' iconColor='info'>
									<CardTitle>Ví dụ cURL đặt đơn tự động</CardTitle>
								</CardLabel>
								<Button
									size='sm'
									color='light'
									icon='ContentCopy'
									onClick={async () => {
										await copyTextToClipboard(curlExample);
										showNotification(
											'Đã sao chép lệnh cURL',
											'Bạn có thể chạy thử ngay trong terminal.',
											'info',
										);
									}}>
									Copy
								</Button>
							</CardHeader>
							<CardBody>
								<pre
									className='p-3 rounded-3 bg-dark text-light small mb-0'
									style={{ overflowX: 'auto' }}>
									{curlExample}
								</pre>
							</CardBody>
						</Card>
					</div>
				</div>
			</Page>
		</PageWrapper>
	);
};

export default ApiDocsPage;
