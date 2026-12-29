import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import FreeMmoToolsHub from '../../components/s88/FreeMmoToolsHub';
import SharedFreeToolsGallery from '../../components/s88/SharedFreeToolsGallery';

const FreeToolsPage = () => {
	const navigate = useNavigate();
	const [activeTab, setActiveTab] = useState<'web' | 'shared'>('web');
	const [sharedCount, setSharedCount] = useState<number>(6);

	return (
		<PageWrapper title='Tiện ích & Chia sẻ Tool MMO'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='Handyman' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tiện ích MMO Miễn Phí</div>
						<div className='small text-muted'>
							Công cụ xử lý nhanh trên trình duyệt &amp; Kho chia sẻ Tool, Extension,
							Kịch bản miễn phí cho cộng đồng S88
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<div className='d-flex align-items-center gap-2'>
						<Button
							color='light'
							icon='AutoAwesome'
							className='border fw-semibold s88-subheader-btn d-none d-sm-inline-flex'
							onClick={() => navigate('/software')}>
							Phần mềm &amp; AI
						</Button>
						<Button
							color='light'
							icon='CardGiftcard'
							className='border fw-semibold s88-subheader-btn'
							onClick={() => navigate('/tools')}>
							Đối tác &amp; API
						</Button>
					</div>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				{/* Clean 2-Mode Hub Switcher */}
				<div className='d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4'>
					<div className='s88-hub-bar'>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'web' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('web')}>
							<Icon icon='Bolt' size='sm' />
							<span>Công cụ Web chạy nhanh (9)</span>
						</button>
						<button
							type='button'
							className={`s88-hub-tab ${activeTab === 'shared' ? 'is-active' : ''}`}
							onClick={() => setActiveTab('shared')}>
							<Icon icon='FolderSpecial' size='sm' />
							<span>Kho Chia Sẻ Tool Miễn Phí ({sharedCount})</span>
						</button>
					</div>

					{activeTab === 'web' ? (
						<button
							type='button'
							className='s88-ft-share-cta'
							onClick={() => setActiveTab('shared')}>
							<Icon icon='Extension' size='sm' />
							<span>Tải Extension, Script &amp; Kịch bản Seeding miễn phí →</span>
						</button>
					) : (
						<span className='small text-muted d-inline-flex align-items-center gap-1'>
							<Icon icon='VerifiedUser' size='sm' color='success' />
							<span>Kiểm duyệt &amp; cập nhật trực tiếp bởi đội ngũ S88</span>
						</span>
					)}
				</div>

				{activeTab === 'web' ? (
					<FreeMmoToolsHub />
				) : (
					<SharedFreeToolsGallery onCountChange={setSharedCount} />
				)}
			</Page>
		</PageWrapper>
	);
};

export default FreeToolsPage;
