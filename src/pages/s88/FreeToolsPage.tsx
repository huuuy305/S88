import React from 'react';
import { useNavigate } from 'react-router-dom';
import PageWrapper from '../../layout/PageWrapper/PageWrapper';
import SubHeader, { SubHeaderLeft, SubHeaderRight } from '../../layout/SubHeader/SubHeader';
import Page from '../../layout/Page/Page';
import Button from '../../components/bootstrap/Button';
import Icon from '../../components/icon/Icon';
import FreeMmoToolsHub from '../../components/s88/FreeMmoToolsHub';

const FreeToolsPage = () => {
	const navigate = useNavigate();

	return (
		<PageWrapper title='Tiện ích miễn phí'>
			<SubHeader>
				<SubHeaderLeft>
					<Icon icon='AutoAwesome' size='2x' color='primary' className='me-2' />
					<div>
						<div className='fw-bold fs-5'>Tiện ích &amp; Công cụ MMO Miễn phí</div>
						<div className='small text-muted'>
							Bộ 9 công cụ hỗ trợ quản lý tài khoản, 2FA, tách UID, tạo Bio &amp; QR
							miễn phí 100%
						</div>
					</div>
				</SubHeaderLeft>
				<SubHeaderRight>
					<Button
						color='light'
						icon='CardGiftcard'
						className='border fw-semibold s88-subheader-btn'
						onClick={() => navigate('/tools')}>
						Đối tác &amp; API
					</Button>
				</SubHeaderRight>
			</SubHeader>

			<Page>
				<FreeMmoToolsHub />
			</Page>
		</PageWrapper>
	);
};

export default FreeToolsPage;
